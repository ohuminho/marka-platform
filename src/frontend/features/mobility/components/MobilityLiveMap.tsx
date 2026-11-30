"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap, type Marker } from "maplibre-gl";
import LeafletRouteFallback from "./LeafletRouteFallback";

export type MobilityMapPoint = { lat: number; lon: number; label: string };
export type MobilityRoute = {
  distanceMeters: number;
  durationSeconds: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  fare?: { currency: string; totalMinor: string; totalAOA: number; quoteId: string; expiresAt?: string } | null;
  fares?: Record<string, { currency: string; totalMinor: string; totalAOA: number; quoteId: string; expiresAt?: string } | null>;
  fareStatus?: string;
};

export type MobilityRouteStatus = { state: "idle" | "calculating" | "ready" | "error"; message: string };

type Props = {
  /** Backward-compatible callback for legacy MobilityExperience callers. */
  onPointsChange?: (points: { origin: MobilityMapPoint | null; destination: MobilityMapPoint | null }) => void;
  onRouteChange?: (route: MobilityRoute | null) => void;
  onRouteStatusChange?: (status: MobilityRouteStatus) => void;
  serviceType?: string;
  serviceTypes?: string;
  organizationId?: string;
  quoteRefreshKey?: number;
  driverPoint?: { lat: number; lon: number; bearing?: number | null } | null;
  driverRouteGeometry?: MobilityRoute["geometry"] | null;
  originPoint?: MobilityMapPoint | null;
  destinationPoint?: MobilityMapPoint | null;
  mapPickMode?: "origin" | "destination" | null;
  onMapPointSelect?: (point: MobilityMapPoint) => void;
};

const PRIMARY_STYLE = "https://tiles.openfreemap.org/styles/positron";

function markerElement(kind: "pickup" | "dropoff" | "driver") {
  const el = document.createElement("div");
  el.className = "marka-map-marker marka-map-marker--" + kind + (kind === "pickup" ? " marka-route-pulse" : "");
  if (kind === "driver") {
    el.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 19.5 7.5 12a3 3 0 0 1 2.8-2h11.4a3 3 0 0 1 2.8 2l2.5 7.5v5H5z" fill="#171717" stroke="#E5B84B" stroke-width="1.6"/><path d="M10 12h12l2 5H8z" fill="#737373"/><circle cx="10" cy="24" r="2.2" fill="#09090B" stroke="#E5B84B"/><circle cx="22" cy="24" r="2.2" fill="#09090B" stroke="#E5B84B"/></svg>';
  } else {
    el.innerHTML = "<span>" + (kind === "pickup" ? "A" : "B") + "</span>";
  }
  return el;
}


function RouteSvgFallback({
  route,
  origin,
  destination,
  driverRoute,
  driver,
}: {
  route: MobilityRoute | null;
  origin: MobilityMapPoint | null;
  destination: MobilityMapPoint | null;
  driverRoute: MobilityRoute["geometry"] | null;
  driver: { lat: number; lon: number } | null;
}) {
  const allCoordinates = [
    ...(route?.geometry.coordinates ?? []),
    ...(driverRoute?.coordinates ?? []),
    ...(origin ? [[origin.lon, origin.lat] as [number, number]] : []),
    ...(destination ? [[destination.lon, destination.lat] as [number, number]] : []),
    ...(driver ? [[driver.lon, driver.lat] as [number, number]] : []),
  ];
  if (!allCoordinates.length) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#101318] px-8 text-center">
        <div className="max-w-xs">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl border border-[#E5B84B]/25 bg-[#E5B84B]/10 text-[#E5B84B]">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20z" />
              <path d="M9 4v13.5M15 6.5V20" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-white">Percurso MARKA</p>
          <p className="mt-1 text-xs text-white/55">Seleccione a partida e o destino para visualizar o caminho.</p>
        </div>
      </div>
    );
  }

  const latitudes = allCoordinates.map((point) => point[1]);
  const midLat = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const cosLat = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
  const project = (point: [number, number]) => [point[0] * cosLat, -point[1]] as const;
  const projected = allCoordinates.map((point) => project(point as [number, number]));
  const minX = Math.min(...projected.map((point) => point[0]));
  const maxX = Math.max(...projected.map((point) => point[0]));
  const minY = Math.min(...projected.map((point) => point[1]));
  const maxY = Math.max(...projected.map((point) => point[1]));
  const span = Math.max(maxX - minX, maxY - minY, 0.002);
  const pad = span * 0.18;
  const width = 1000;
  const height = 620;
  const scale = Math.min((width - 2 * 72) / (maxX - minX + pad * 2), (height - 2 * 72) / (maxY - minY + pad * 2));
  const pointToSvg = (point: [number, number]) => {
    const [x, y] = project(point);
    return [width / 2 + (x - (minX + maxX) / 2) * scale, height / 2 + (y - (minY + maxY) / 2) * scale] as const;
  };
  const toPath = (coordinates: [number, number][]) => coordinates.map((point, index) => {
    const [x, y] = pointToSvg(point);
    return (index === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
  }).join(" ");
  const originXY = origin ? pointToSvg([origin.lon, origin.lat]) : null;
  const destinationXY = destination ? pointToSvg([destination.lon, destination.lat]) : null;
  const driverXY = driver ? pointToSvg([driver.lon, driver.lat]) : null;

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#101318]">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full" role="img" aria-label="Representação SVG do percurso rodoviário MARKA">
        <defs>
          <pattern id="marka-svg-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#FFFFFF" strokeOpacity=".035" strokeWidth="1" />
          </pattern>
          <filter id="marka-svg-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <rect width={width} height={height} fill="url(#marka-svg-grid)" />
        {Array.from({ length: 7 }, (_, index) => (
          <path key={index} d={`M ${-100 + index * 190} 0 L ${index * 190 + 100} ${height}`} stroke="#FFFFFF" strokeOpacity=".035" strokeWidth="18" fill="none" />
        ))}
        {driverRoute?.coordinates?.length ? (
          <path d={toPath(driverRoute.coordinates)} fill="none" stroke="#E5B84B" strokeOpacity=".45" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="13 12" />
        ) : null}
        {route?.geometry.coordinates?.length ? (
          <>
            <path d={toPath(route.geometry.coordinates)} fill="none" stroke="#E5B84B" strokeOpacity=".2" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" filter="url(#marka-svg-glow)" />
            <path d={toPath(route.geometry.coordinates)} fill="none" stroke="#E5B84B" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : null}
        {originXY ? <g><circle cx={originXY[0]} cy={originXY[1]} r="17" fill="#16A36A" stroke="#FFFFFF" strokeWidth="4" /><text x={originXY[0]} y={originXY[1] + 5} fill="#FFFFFF" fontSize="15" fontWeight="700" textAnchor="middle">A</text></g> : null}
        {destinationXY ? <g><circle cx={destinationXY[0]} cy={destinationXY[1]} r="17" fill="#D94A4A" stroke="#FFFFFF" strokeWidth="4" /><text x={destinationXY[0]} y={destinationXY[1] + 5} fill="#FFFFFF" fontSize="15" fontWeight="700" textAnchor="middle">B</text></g> : null}
        {driverXY ? <g><circle cx={driverXY[0]} cy={driverXY[1]} r="13" fill="#171717" stroke="#E5B84B" strokeWidth="5" /><path d={`M ${driverXY[0]-5} ${driverXY[1]+3} l5 -10 5 10z`} fill="#E5B84B" /></g> : null}
      </svg>
      <div className="absolute bottom-5 left-4 right-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#09090B]/85 px-3 py-2 text-[10px] text-white/70 backdrop-blur">
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Partida</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Destino</span>
        <span className="flex items-center gap-2"><i className="h-1 w-5 rounded bg-[#E5B84B]" /> Percurso rodoviário</span>
      </div>
    </div>
  );
}

export default function MobilityLiveMap({
  onRouteChange,
  onRouteStatusChange,
  serviceType = "TAXI",
  serviceTypes = serviceType,
  organizationId,
  quoteRefreshKey = 0,
  driverPoint = null,
  driverRouteGeometry = null,
  originPoint = null,
  destinationPoint = null,
  mapPickMode = null,
  onMapPointSelect,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<{ pickup: Marker | null; dropoff: Marker | null; driver: Marker | null }>({
    pickup: null,
    dropoff: null,
    driver: null,
  });
  const requestRef = useRef(0);
  const mapPickModeRef = useRef(mapPickMode);
  const onMapPointSelectRef = useRef(onMapPointSelect);
  const driverAnimationRef = useRef<number | null>(null);
  const routeRef = useRef<MobilityRoute | null>(null);
  const driverRouteRef = useRef<MobilityRoute["geometry"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Defina a partida e o destino para calcular a rota.");
  const [mapError, setMapError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [displayRoute, setDisplayRoute] = useState<MobilityRoute | null>(null);
  const [leafletFailed, setLeafletFailed] = useState(false);

  useEffect(() => {
    mapPickModeRef.current = mapPickMode;
    onMapPointSelectRef.current = onMapPointSelect;
  }, [mapPickMode, onMapPointSelect]);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    // MapLibre initializes WebGL in its constructor. If the device cannot
    // create a WebGL context, the constructor failure activates the next renderer.
    let map: MapLibreMap;
    let initializedMap: MapLibreMap | null = null;
    let resize: ResizeObserver | null = null;
    let rendererErrors = 0;
    let styleLoaded = false;
    let styleTimeout: number | null = null;
    let tilesTimeout: number | null = null;
    try {
      map = new maplibregl.Map({
        container: hostRef.current,
        style: PRIMARY_STYLE,
        center: [13.23, -8.83],
        zoom: 11,
        attributionControl: {},
        // One-finger pan and tap selection must work on ordinary phones.
        cooperativeGestures: false,
        pitchWithRotate: false,
        dragRotate: false,
        maxPitch: 0,
      });
      initializedMap = map;
      mapRef.current = map;
      map.on("click", (event) => {
        const mode = mapPickModeRef.current;
        if (!mode) return;
        const point = {
          lat: event.lngLat.lat,
          lon: event.lngLat.lng,
          label: (mode === "origin" ? "Partida" : "Destino") + " escolhido no mapa (" +
            event.lngLat.lat.toFixed(5) + ", " + event.lngLat.lng.toFixed(5) + ")",
        };
        onMapPointSelectRef.current?.(point);
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      // If the vector style stalls without emitting a useful error, move to
      // the Leaflet renderer instead of leaving the passenger on a blank map.
      styleTimeout = window.setTimeout(() => {
        if (!styleLoaded) setMapError("O mapa principal demorou a responder. A activar o mapa alternativo.");
      }, 8000);
      map.on("style.load", () => {
        styleLoaded = true;
        if (styleTimeout !== null) window.clearTimeout(styleTimeout);
        setMapReady(true);
        map.addSource("marka-route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "marka-route-glow",
          type: "line",
          source: "marka-route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#E5B84B", "line-width": 10, "line-opacity": 0.16, "line-blur": 4 },
        });
        map.addLayer({
          id: "marka-route-line",
          type: "line",
          source: "marka-route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#E5B84B", "line-width": 4, "line-opacity": 0.98 },
        });
        map.addSource("marka-driver-route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "marka-driver-route-line",
          type: "line",
          source: "marka-driver-route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#E5B84B", "line-width": 2.5, "line-opacity": 0.42, "line-dasharray": [2, 2] },
        });
        if (driverRouteRef.current) {
          (map.getSource("marka-driver-route") as GeoJSONSource).setData({
            type: "Feature",
            properties: {},
            geometry: driverRouteRef.current,
          });
        }
        if (routeRef.current) {
          (map.getSource("marka-route") as GeoJSONSource).setData({
            type: "Feature",
            properties: {},
            geometry: routeRef.current.geometry,
          });
        }
        map.resize();
        // A loaded style is not enough: the passenger needs actual road tiles.
        // Switch to Leaflet if the basemap remains empty or stalled.
        tilesTimeout = window.setTimeout(() => {
          if (!map.areTilesLoaded()) {
            setMapError("As imagens do mapa não chegaram a carregar. A activar o mapa alternativo.");
          }
        }, 9000);
      });
      map.on("idle", () => {
        if (tilesTimeout !== null && map.areTilesLoaded()) {
          window.clearTimeout(tilesTimeout);
          tilesTimeout = null;
        }
      });
      map.on("error", (event) => {
        if (!event.error?.message) return;
        rendererErrors += 1;
        if (rendererErrors >= 3 || /webgl|context/i.test(event.error.message)) {
          setMapError("A alternar automaticamente para o mapa de reserva.");
        }
      });
      resize = new ResizeObserver(() => map.resize());
      resize.observe(hostRef.current);
    } catch (error) {
      try { initializedMap?.remove(); } catch { /* Ignore partial MapLibre initialization cleanup. */ }
      mapRef.current = null;
      const fallbackMessage = error instanceof Error && /webgl|context/i.test(error.message)
        ? "Não foi possível iniciar o mapa neste dispositivo. A rota e o preço continuam independentes do mapa."
        : "Não foi possível iniciar a visualização do mapa. A rota e o preço continuam independentes do mapa.";
      queueMicrotask(() => {
        if (hostRef.current) setMapError(fallbackMessage);
      });
      return;
    }

    return () => {
      resize?.disconnect();
      if (styleTimeout !== null) window.clearTimeout(styleTimeout);
      if (tilesTimeout !== null) window.clearTimeout(tilesTimeout);
      if (driverAnimationRef.current !== null) cancelAnimationFrame(driverAnimationRef.current);
      Object.values(markersRef.current).forEach((marker) => marker?.remove());
      if (mapRef.current === map) {
        map.remove();
        mapRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapError) return;
    const map = mapRef.current;
    if (!map) return;
    Object.values(markersRef.current).forEach((marker) => marker?.remove());
    markersRef.current = { pickup: null, dropoff: null, driver: null };
    map.remove();
    mapRef.current = null;
  }, [mapError]);

  const calculateRoute = useCallback(async (from: MobilityMapPoint, to: MobilityMapPoint) => {
    const id = ++requestRef.current;
    setBusy(true);
    setDisplayRoute(null);
    setRouteError(null);
    setStatus("A calcular a rota rodoviária…");
    onRouteStatusChange?.({ state: "calculating", message: "A calcular a rota rodoviária…" });
    try {
      const query = new URLSearchParams({
        originLat: String(from.lat),
        originLng: String(from.lon),
        destinationLat: String(to.lat),
        destinationLng: String(to.lon),
        serviceType,
        serviceTypes,
      });
      const response = await fetch("/api/mobility/routing/geometry?" + query.toString(), {
        credentials: "include",
        cache: "no-store",
        headers: organizationId ? { "X-Organization-Id": organizationId } : undefined,
        // Route calculation includes session validation, provider routing and server-side fare lookup.
        // A 2.5s client cutoff was aborting valid requests on slower mobile networks.
        signal: AbortSignal.timeout(8000),
      });
      const data = await response.json() as {
        route?: MobilityRoute;
        fare?: { currency: string; totalMinor: string; totalAOA: number; quoteId: string; expiresAt?: string } | null;
        fareStatus?: string;
        fares?: Record<string, { currency: string; totalMinor: string; totalAOA: number; quoteId: string; expiresAt?: string } | null>;
        message?: string;
      };
      if (!response.ok || !data.route) throw new Error(data.message || "Rota indisponível.");
      if (id !== requestRef.current) return;
      const resolvedRoute: MobilityRoute = {
        ...data.route,
        fare: data.fare ?? null,
        fares: data.fares ?? (data.fare ? { [serviceType]: data.fare } : {}),
        fareStatus: data.fareStatus ?? "TARIFF_NOT_CONFIGURED",
      };
      routeRef.current = resolvedRoute;
      setDisplayRoute(resolvedRoute);
      const map = mapRef.current;
      const source = map?.getSource("marka-route") as GeoJSONSource | undefined;
      source?.setData({ type: "Feature", properties: {}, geometry: resolvedRoute.geometry });
      const coordinates = resolvedRoute.geometry.coordinates;
      if (map && map.isStyleLoaded() && coordinates.length) {
        const bounds = coordinates.reduce(
          (value, coordinate) => value.extend(coordinate as [number, number]),
          new maplibregl.LngLatBounds(coordinates[0], coordinates[0]),
        );
        map.fitBounds(bounds, {
          padding: { top: 104, right: 44, bottom: Math.min(260, Math.round(window.innerHeight * 0.32)), left: 44 },
          maxZoom: 16,
          duration: 250,
        });
      }
      onRouteChange?.(resolvedRoute);
      onRouteStatusChange?.({ state: "ready", message: "Rota calculada. A tarifa foi validada no servidor." });
      setRouteError(null);
      setStatus("Rota calculada.");
    } catch (error) {
      if (id === requestRef.current) {
        routeRef.current = null;
        setDisplayRoute(null);
        (mapRef.current?.getSource("marka-route") as GeoJSONSource | undefined)?.setData({
          type: "FeatureCollection",
          features: [],
        });
        onRouteChange?.(null);
        const message = error instanceof Error && error.name === "TimeoutError"
          ? "O cálculo da rota demorou mais do que o esperado. Verifique a ligação e tente novamente."
          : error instanceof Error ? error.message : "Falha ao calcular a rota.";
        setRouteError(message);
        setStatus(message);
        onRouteStatusChange?.({ state: "error", message });
      }
    } finally {
      if (id === requestRef.current) setBusy(false);
    }
  }, [onRouteChange, onRouteStatusChange, organizationId, serviceType, serviceTypes]);

  useEffect(() => {
    // Invalidate stale geometry immediately when either selected point changes.
    // Route calculation remains independent from map initialization and WebGL.
    requestRef.current += 1;
    routeRef.current = null;
    (mapRef.current?.getSource("marka-route") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: [],
    });
    if (originPoint && destinationPoint) {
      const routeTimer = window.setTimeout(() => {
        void calculateRoute(originPoint, destinationPoint);
      }, 0);
      return () => window.clearTimeout(routeTimer);
    }
    onRouteChange?.(null);
    onRouteStatusChange?.({
      state: "idle",
      message: !originPoint ? "Defina o ponto de partida." : "Selecione um destino para calcular a rota.",
    });
    const resetTimer = window.setTimeout(() => {
      setBusy(false);
      setStatus("Defina a partida e o destino para calcular a rota.");
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [
    originPoint?.lat,
    originPoint?.lon,
    originPoint?.label,
    destinationPoint?.lat,
    destinationPoint?.lon,
    destinationPoint?.label,
    calculateRoute,
    quoteRefreshKey,
    onRouteChange,
    onRouteStatusChange,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    markersRef.current.pickup?.remove();
    markersRef.current.dropoff?.remove();
    markersRef.current.pickup = originPoint
      ? new maplibregl.Marker({ element: markerElement("pickup") }).setLngLat([originPoint.lon, originPoint.lat]).addTo(map)
      : null;
    markersRef.current.dropoff = destinationPoint
      ? new maplibregl.Marker({ element: markerElement("dropoff") }).setLngLat([destinationPoint.lon, destinationPoint.lat]).addTo(map)
      : null;
    if (originPoint && destinationPoint) {
      // If routing completed before MapLibre became ready, fit the camera now.
      // Prefer the road geometry; otherwise frame both selected coordinates.
      const routeCoordinates = routeRef.current?.geometry.coordinates;
      const coordinates: [number, number][] = routeCoordinates && routeCoordinates.length >= 2
        ? routeCoordinates
        : [
            [originPoint.lon, originPoint.lat],
            [destinationPoint.lon, destinationPoint.lat],
          ];
      const first = coordinates[0];
      const last = coordinates[coordinates.length - 1];
      if (Math.abs(first[0] - last[0]) < 0.00001 && Math.abs(first[1] - last[1]) < 0.00001) {
        map.flyTo({ center: [originPoint.lon, originPoint.lat], zoom: 15, duration: 650 });
      } else {
        const bounds = coordinates.reduce(
          (value, coordinate) => value.extend(coordinate),
          new maplibregl.LngLatBounds(coordinates[0], coordinates[0]),
        );
        map.fitBounds(bounds, {
          padding: { top: 104, right: 44, bottom: Math.min(260, Math.round(window.innerHeight * 0.32)), left: 44 },
          maxZoom: 16,
          duration: 650,
        });
      }
    } else {
      (map.getSource("marka-route") as GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: [],
      });
      const focus = originPoint || destinationPoint;
      if (focus) map.flyTo({ center: [focus.lon, focus.lat], zoom: 15, duration: 650 });
    }
  }, [
    originPoint?.lat,
    originPoint?.lon,
    originPoint?.label,
    destinationPoint?.lat,
    destinationPoint?.lon,
    destinationPoint?.label,
    mapReady,
  ]);

  useEffect(() => {
    driverRouteRef.current = driverRouteGeometry;
    const source = mapReady ? mapRef.current?.getSource("marka-driver-route") as GeoJSONSource | undefined : undefined;
    source?.setData(driverRouteGeometry
      ? { type: "Feature", properties: {}, geometry: driverRouteGeometry }
      : { type: "FeatureCollection", features: [] });
  }, [driverRouteGeometry, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!driverPoint) {
      if (driverAnimationRef.current !== null) cancelAnimationFrame(driverAnimationRef.current);
      driverAnimationRef.current = null;
      markersRef.current.driver?.remove();
      markersRef.current.driver = null;
      return;
    }
    if (!markersRef.current.driver) {
      markersRef.current.driver = new maplibregl.Marker({
        element: markerElement("driver"),
        className: "marka-driver-marker",
        rotationAlignment: "map",
      }).setLngLat([driverPoint.lon, driverPoint.lat]).addTo(map);
    } else {
      if (driverAnimationRef.current !== null) cancelAnimationFrame(driverAnimationRef.current);
      const marker = markersRef.current.driver;
      const start = marker.getLngLat();
      const target = { lng: driverPoint.lon, lat: driverPoint.lat };
      const distance = Math.hypot(target.lng - start.lng, target.lat - start.lat);
      const duration = Math.min(6500, Math.max(900, distance * 111_000 / 8 * 1000));
      const startedAt = performance.now();
      const animate = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        marker.setLngLat([
          start.lng + (target.lng - start.lng) * eased,
          start.lat + (target.lat - start.lat) * eased,
        ]);
        if (progress < 1) driverAnimationRef.current = requestAnimationFrame(animate);
        else driverAnimationRef.current = null;
      };
      driverAnimationRef.current = requestAnimationFrame(animate);
    }
    markersRef.current.driver.setRotation(Number.isFinite(driverPoint.bearing) ? Number(driverPoint.bearing) : 0);
  }, [driverPoint?.lat, driverPoint?.lon, driverPoint?.bearing, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = mapPickMode ? "crosshair" : "";
  }, [mapPickMode, mapReady]);

  return (
    <div className="marka-mobility-map absolute inset-0">
      {mapError && !leafletFailed ? (
        <LeafletRouteFallback
          route={displayRoute?.geometry ?? null}
          origin={originPoint}
          destination={destinationPoint}
          driverRoute={driverRouteGeometry}
          driver={driverPoint}
          onFailure={() => setLeafletFailed(true)}
          mapPickMode={mapPickMode}
          onMapPointSelect={onMapPointSelect}
        />
      ) : null}
      {leafletFailed ? <RouteSvgFallback route={displayRoute} origin={originPoint} destination={destinationPoint} driverRoute={driverRouteGeometry} driver={driverPoint} /> : null}
      <div ref={hostRef} className={"absolute inset-0 " + (mapError ? "invisible" : "")} role="application" aria-label="Mapa de mobilidade MARKA" />
      {mapPickMode && (
        <div className="pointer-events-none absolute left-4 right-4 top-[76px] z-20 rounded-xl border border-[#E5B84B]/45 bg-[#141417]/95 px-3 py-2.5 text-center text-[11px] font-semibold text-[#F2CF78] shadow-xl backdrop-blur-lg">
          Toque no mapa para definir {mapPickMode === "origin" ? "o ponto de partida" : "o destino"}
        </div>
      )}
      <div className={"absolute left-4 right-4 z-10 ml-auto max-w-[min(78vw,360px)] rounded-xl border border-white/10 bg-[#141417]/90 px-3 py-2 text-[10px] text-white/65 shadow-xl backdrop-blur-lg " + (mapPickMode ? "top-[126px]" : "top-[76px]")} role={routeError ? "alert" : "status"} aria-live="polite">
        <span className={"mr-1.5 inline-block h-1.5 w-1.5 rounded-full " + (routeError ? "bg-rose-400" : busy ? "animate-pulse bg-amber-300" : "bg-[#E5B84B]")} />
        {busy ? "A calcular rota…" : status}
        {routeError && originPoint && destinationPoint && (
          <button
            type="button"
            onClick={() => void calculateRoute(originPoint, destinationPoint)}
            disabled={busy}
            className="ml-2 rounded-lg border border-[#E5B84B]/40 px-2 py-1 font-semibold text-[#F2CF78] disabled:opacity-50"
          >
            Tentar novamente
          </button>
        )}
      </div>
      {leafletFailed && (
        <span className="absolute right-4 top-[76px] z-10 rounded-full border border-white/10 bg-[#141417]/75 px-2.5 py-1 text-[9px] text-white/55 backdrop-blur">
          Visualização simplificada
        </span>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#09090B] via-[#09090B]/55 to-transparent" />
    </div>
  );
}
