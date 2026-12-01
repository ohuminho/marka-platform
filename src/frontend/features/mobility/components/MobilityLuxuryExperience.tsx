"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/frontend/providers/auth/AuthProvider";
import MobilityLiveMap, { type MobilityMapPoint, type MobilityRoute, type MobilityRouteStatus } from "@/frontend/features/mobility/components/MobilityLiveMap";
import MarkaVehicleIllustration from "@/frontend/features/mobility/components/MarkaVehicleIllustration";
import MarketplaceCallPanel from "@/frontend/features/communications/components/MarketplaceCallPanel";
import {
  BasculanteSVG,
  CanterDynaSVG,
  CarrinhaFechadaSVG,
  PickupHiluxSVG,
  SedanExecutivoSVG,
} from "@/frontend/features/mobility/components/VehicleIcons";

type Group = "EXECUTIVE" | "MOTO";
type Ride = {
  id: string;
  reference?: string | null;
  status: string;
  serviceType?: string;
  pickupLatitude?: number | string | null;
  pickupLongitude?: number | string | null;
  pickupAddress?: string | null;
  dropoffLatitude?: number | string | null;
  dropoffLongitude?: number | string | null;
  dropoffAddress?: string | null;
  driver?: {
    user?: {
      name?: string | null;
      isIdentityVerified?: boolean;
      rating?: number | null;
      profile?: { avatarUrl?: string | null } | null;
    } | null;
    latitude?: number | null;
    longitude?: number | null;
    location?: { latitude?: number | string | null; longitude?: number | string | null; heading?: number | string | null } | null;
  } | null;
  vehicle?: { make?: string | null; model?: string | null; plateNumber?: string | null; registrationNumber?: string | null } | null;
  metadata?: { estimatedFareMinor?: string | null } | null;
};
type RideResponse = { ride?: Ride | null; orchestration?: { currentStep?: string | null; recoveryRequired?: boolean } | null; recoveryRequired?: boolean; pricing?: { finalFareMinor?: string; promotionApplied?: boolean; promotionDiscountMinor?: string } | null; message?: string; code?: string };
type Quote = { currency: string; totalMinor: string; totalAOA: number; quoteId: string; expiresAt?: string };
type Place = { label: string; lat: number; lon: number };

async function searchPlacesInAngola(value: string, signal: AbortSignal): Promise<Place[]> {
  const response = await fetch(
    "/api/mobility/places/search?q=" + encodeURIComponent(value) + "&country=AO",
    {
      signal,
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    },
  );
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("A sessão expirou. Entre novamente para pesquisar lugares.");
    }
    if (response.status === 429) {
      throw new Error("A pesquisa atingiu temporariamente o limite. Aguarde um momento.");
    }
    if (response.status === 503) {
      throw new Error("O serviço de localização está temporariamente indisponível. Pode marcar o ponto directamente no mapa.");
    }
    throw new Error("Não foi possível pesquisar lugares agora.");
  }
  const data = await response.json() as { places?: Place[] };
  return (data.places ?? []).filter((place) =>
    typeof place.label === "string"
    && place.label.trim().length > 0
    && Number.isFinite(place.lat)
    && Number.isFinite(place.lon)
    && place.lat >= -90 && place.lat <= 90
    && place.lon >= -180 && place.lon <= 180,
  );
}

const choices: Record<Group, Array<{ id: string; title: string; detail: string; icon: string }>> = {
  EXECUTIVE: [
    { id: "TAXI", title: "Táxi normal", detail: "Viatura ligeira · até 4 passageiros", icon: "sedan" },
    { id: "EXECUTIVE", title: "Executivo", detail: "Sedan de luxo · até 4 passageiros", icon: "EXECUTIVE_SEDAN" },
  ],
  MOTO: [{ id: "MOTO_TAXI", title: "Moto", detail: "Moto-táxi · 1 passageiro", icon: "motorcycle" }],
};

const labels: Record<string, string> = {
  REQUESTED: "Pedido recebido",
  SEARCHING: "A procurar motorista",
  MATCHED: "Motorista identificado",
  DRIVER_ASSIGNED: "Motorista atribuído",
  DRIVER_ACCEPTED: "Motorista confirmou",
  DRIVER_ARRIVING: "Motorista a caminho",
  DRIVER_ARRIVED: "Motorista chegou",
  TRIP_STARTED: "Viagem iniciada",
  TRIP_IN_PROGRESS: "Em viagem",
  COMPLETED: "Viagem concluída",
};

const fmt = (value: number) => new Intl.NumberFormat("pt-PT", {
  style: "currency",
  currency: "AOA",
  maximumFractionDigits: 0,
}).format(value);

function VehicleArt({ kind }: { kind: string }) {
  const className = "h-12 w-28";
  if (kind === "sedan") return <SedanExecutivoSVG className={className} />;
  if (kind === "pickup") return <PickupHiluxSVG className={className} />;
  if (kind === "canter") return <CanterDynaSVG className={className} />;
  if (kind === "van") return <CarrinhaFechadaSVG className={className} />;
  if (kind === "tipper") return <BasculanteSVG className={className} />;
  return <MarkaVehicleIllustration kind={kind} className={className} />;
}

export default function MobilityLuxuryExperience() {
  const { user, activeOrganization } = useAuth();
  const router = useRouter();
  const organizationId = activeOrganization?.id;

  const [drawer, setDrawer] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [sheetMinimized, setSheetMinimized] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "DIGITAL">("CASH");
  const [group, setGroup] = useState<Group>("EXECUTIVE");
  const [serviceType, setServiceType] = useState("TAXI");
  const [origin, setOrigin] = useState<MobilityMapPoint | null>(null);
  const [originText, setOriginText] = useState("");
  const [originSuggestions, setOriginSuggestions] = useState<Place[]>([]);
  const [originSearchBusy, setOriginSearchBusy] = useState(false);
  const [originSearchError, setOriginSearchError] = useState<string | null>(null);
  const [destination, setDestination] = useState<MobilityMapPoint | null>(null);
  const [mapPickMode, setMapPickMode] = useState<"origin" | "destination" | null>(null);
  const [route, setRoute] = useState<MobilityRoute | null>(null);
  const [routeStatus, setRouteStatus] = useState<MobilityRouteStatus>({ state: "idle", message: "Defina a partida e o destino." });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteRefreshKey, setQuoteRefreshKey] = useState(0);
  const [fareStatus, setFareStatus] = useState("NO_ROUTE");
  const [fareByService, setFareByService] = useState<Record<string, Quote | null>>({});
  const [passengers, setPassengers] = useState<number | "">("");
  const [safety, setSafety] = useState("STANDARD");
  const [destinationText, setDestinationText] = useState("");
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [destinationSearchError, setDestinationSearchError] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [retryingRide, setRetryingRide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [confirmedFareMinor, setConfirmedFareMinor] = useState<string | null>(null);
  const [rideMessage, setRideMessage] = useState<string | null>(null);
  const [communicationLoading, setCommunicationLoading] = useState(false);
  const [communicationError, setCommunicationError] = useState<string | null>(null);
  const [communicationThreadId, setCommunicationThreadId] = useState<string | null>(null);
  const [callPanelOpen, setCallPanelOpen] = useState(false);
  const [driverEta, setDriverEta] = useState<{ rideId: string; minutes: number } | null>(null);
  const [driverApproachGeometry, setDriverApproachGeometry] = useState<{ rideId: string; geometry: MobilityRoute["geometry"] } | null>(null);
  const recoveryAttemptCountRef = useRef<Map<string, number>>(new Map());
  const recoveryNextAttemptAtRef = useRef<Map<string, number>>(new Map());
  const recoveryInFlightRef = useRef<Set<string>>(new Set());
  const sheetDragStartYRef = useRef<number | null>(null);
  const sheetDragMovedRef = useRef(false);

  const driver = useMemo(() => {
    const lat = Number(ride?.driver?.location?.latitude ?? ride?.driver?.latitude);
    const lon = Number(ride?.driver?.location?.longitude ?? ride?.driver?.longitude);
    const bearing = Number(ride?.driver?.location?.heading);
    return Number.isFinite(lat) && Number.isFinite(lon)
      ? { lat, lon, bearing: Number.isFinite(bearing) ? bearing : null }
      : null;
  }, [ride]);

  const active = Boolean(ride && !["COMPLETED", "CANCELLED", "REJECTED", "EXPIRED", "NO_DRIVER_FOUND", "FAILED"].includes(ride.status));
  const assigned = Boolean(ride?.driver);
  const list = choices[group];
  const serviceTypes = list.map((item) => item.id).join(",");
  const name = user?.profile?.displayName || user?.name || "Utilizador MARKA";
  const etaInput = useRef<{ driver: typeof driver; origin: MobilityMapPoint | null; serviceType: string }>({
    driver: null,
    origin: null,
    serviceType: "TAXI",
  });
  useEffect(() => {
    etaInput.current = { driver, origin, serviceType: ride?.serviceType || serviceType };
  }, [driver, origin, ride?.serviceType, serviceType]);

  const visibleDriverEta = active && assigned && driverEta && driverEta.rideId === ride?.id ? driverEta.minutes : null;
  const visibleDriverApproachGeometry = active && assigned && driverApproachGeometry && driverApproachGeometry.rideId === ride?.id
    ? driverApproachGeometry.geometry
    : null;

  const onRouteStatus = useCallback((value: MobilityRouteStatus) => setRouteStatus(value), []);

  const handleMapPointSelect = useCallback((point: MobilityMapPoint) => {
    if (mapPickMode === "origin") {
      setOrigin(point);
      setOriginText(point.label);
      setOriginSuggestions([]);
      setLocationStatus("Ponto de partida definido no mapa.");
    } else if (mapPickMode === "destination") {
      setDestination(point);
      setDestinationText(point.label);
      setSuggestions([]);
    } else {
      return;
    }
    setMapPickMode(null);
    setSheetMinimized(false);
    setSheetExpanded(false);
    setRoute(null);
    setQuote(null);
    setFareByService({});
    setFareStatus("NO_ROUTE");
    setError(null);
  }, [mapPickMode]);

  const onRoute = useCallback((value: MobilityRoute | null) => {
    setRoute(value);
    const fares = value?.fares ?? (value?.fare ? { [serviceType]: value.fare } : {});
    setFareByService(fares);
    const selectedFare = fares[serviceType] ?? value?.fare ?? null;
    setQuote(selectedFare);
    setFareStatus(selectedFare ? "AVAILABLE" : value?.fareStatus ?? "NO_ROUTE");
  }, [serviceType]);

  useEffect(() => {
    let mounted = true;
    void fetch("/api/mobility/rides", {
      credentials: "include",
      cache: "no-store",
      headers: { "X-Organization-Id": organizationId || "" },
    })
      .then((response) => response.ok ? response.json() : null)
      .then((data: RideResponse | null) => {
        if (!mounted || !data?.ride) return;
        setRide(data.ride);
        setConfirmedFareMinor(typeof data.ride.metadata?.estimatedFareMinor === "string" ? data.ride.metadata.estimatedFareMinor : null);
        if (data.ride.status === "NO_DRIVER_FOUND") {
          setRideMessage("Não encontrámos motoristas disponíveis para esta solicitação. Pode ajustar o pedido ou tentar novamente mais tarde.");
        }
        const ridePickupLat = data.ride.pickupLatitude == null ? Number.NaN : Number(data.ride.pickupLatitude);
        const ridePickupLon = data.ride.pickupLongitude == null ? Number.NaN : Number(data.ride.pickupLongitude);
        const rideDropoffLat = data.ride.dropoffLatitude == null ? Number.NaN : Number(data.ride.dropoffLatitude);
        const rideDropoffLon = data.ride.dropoffLongitude == null ? Number.NaN : Number(data.ride.dropoffLongitude);
        if (Number.isFinite(ridePickupLat) && Number.isFinite(ridePickupLon)) {
          setOrigin({ lat: ridePickupLat, lon: ridePickupLon, label: data.ride.pickupAddress || "Local de recolha" });
        }
        if (Number.isFinite(rideDropoffLat) && Number.isFinite(rideDropoffLon)) {
          setDestination({ lat: rideDropoffLat, lon: rideDropoffLon, label: data.ride.dropoffAddress || "Destino" });
          setDestinationText(data.ride.dropoffAddress || "");
        }
      })
      .catch(() => undefined);
    return () => { mounted = false; };
  }, [organizationId]);

  useEffect(() => {
    if (!ride || ["COMPLETED", "CANCELLED", "REJECTED", "EXPIRED", "NO_DRIVER_FOUND", "FAILED"].includes(ride.status)) return;
    let mounted = true;
    const poll = async () => {
      try {
        const response = await fetch("/api/mobility/rides", {
          credentials: "include",
          cache: "no-store",
          headers: { "X-Organization-Id": organizationId || "" },
        });
        if (!response.ok) return;
        const data = await response.json() as RideResponse;
        if (!mounted || !data.ride) return;
        setRide(data.ride);

        // Bounded recovery retries cover transient client/network failures.
        // Each attempt has a distinct idempotency key; backend state transitions
        // and optimistic version checks prevent concurrent dispatch assignment.
        const recoveryAttempts = recoveryAttemptCountRef.current.get(data.ride.id) ?? 0;
        const recoveryNextAttemptAt = recoveryNextAttemptAtRef.current.get(data.ride.id) ?? 0;
        if (
          data.orchestration?.recoveryRequired &&
          (data.ride.status === "SEARCHING" || data.ride.status === "DRIVER_ASSIGNED") &&
          recoveryAttempts < 3 &&
          Date.now() >= recoveryNextAttemptAt &&
          !recoveryInFlightRef.current.has(data.ride.id)
        ) {
          recoveryInFlightRef.current.add(data.ride.id);
          const attemptNumber = recoveryAttempts + 1;
          try {
            const recoveryResponse = await fetch("/api/mobility/rides/" + encodeURIComponent(data.ride.id), {
              method: "PATCH",
              credentials: "include",
              cache: "no-store",
              headers: {
                "Content-Type": "application/json",
                // A distinct key prevents replaying an earlier recovery event.
                "Idempotency-Key": "marka-ride-auto-recovery-" + data.ride.id + "-" + attemptNumber,
                "X-Organization-Id": organizationId || "",
              },
              body: JSON.stringify({ action: "RETRY_DISPATCH" }),
            });

            if (recoveryResponse.status === 409) {
              // The server's dispatch lease is 120 seconds. Do not burn an
              // automatic attempt or hammer the endpoint while that lease is active.
              recoveryNextAttemptAtRef.current.set(data.ride.id, Date.now() + 120_000);
              return;
            }

            if (recoveryResponse.status === 429) {
              const retryAfter = Number(recoveryResponse.headers.get("Retry-After"));
              const delay = Number.isFinite(retryAfter) && retryAfter > 0
                ? Math.min(120_000, retryAfter * 1000)
                : 30_000;
              recoveryNextAttemptAtRef.current.set(data.ride.id, Date.now() + delay);
              return;
            }

            const recoveryData = await recoveryResponse.json() as RideResponse;
            if (!recoveryResponse.ok) {
              recoveryAttemptCountRef.current.set(data.ride.id, attemptNumber);
              recoveryNextAttemptAtRef.current.set(data.ride.id, Date.now() + Math.min(30_000, 2_500 * (2 ** recoveryAttempts)));
              return;
            }

            recoveryAttemptCountRef.current.set(data.ride.id, attemptNumber);
            if (mounted && recoveryData.ride) {
              setRide(recoveryData.ride);
              setRideMessage(recoveryData.orchestration?.recoveryRequired
                ? "Pedido registado. A procura de motorista continua em recuperação."
                : "A procura de motorista foi retomada para a mesma viagem.");
            }
            if (recoveryData.orchestration?.recoveryRequired) {
              recoveryNextAttemptAtRef.current.set(data.ride.id, Date.now() + Math.min(30_000, 2_500 * (2 ** recoveryAttempts)));
            } else {
              recoveryNextAttemptAtRef.current.delete(data.ride.id);
            }
          } catch {
            recoveryAttemptCountRef.current.set(data.ride.id, attemptNumber);
            recoveryNextAttemptAtRef.current.set(data.ride.id, Date.now() + Math.min(30_000, 2_500 * (2 ** recoveryAttempts)));
          } finally {
            recoveryInFlightRef.current.delete(data.ride.id);
          }
        }
      } catch {
        // Retry status retrieval on the next polling cycle.
      }
    };
    const timer = window.setInterval(() => void poll(), 2500);
    return () => { mounted = false; window.clearInterval(timer); };
  }, [ride?.id, ride?.status, organizationId]);

  useEffect(() => {
    const value = originText.trim();
    if (value.length < 2 || value === "A minha localização GPS" || (origin && value === origin.label) || active) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setOriginSearchBusy(true);
      try {
        const places = await searchPlacesInAngola(value, controller.signal);
        if (!controller.signal.aborted) {
          setOriginSuggestions(places);
          setOriginSearchError(places.length ? null : "Não encontrámos resultados. Experimente acrescentar o município ou a província.");
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setOriginSuggestions([]);
          setOriginSearchError(failure instanceof Error ? failure.message : "A pesquisa de locais está temporariamente indisponível.");
        }
      } finally {
        if (!controller.signal.aborted) setOriginSearchBusy(false);
      }
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [originText, origin, active]);

  useEffect(() => {
    const value = destinationText.trim();
    if (value.length < 2 || active) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchBusy(true);
      try {
        const places = await searchPlacesInAngola(value, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(places);
          setDestinationSearchError(places.length ? null : "Não encontrámos esse local. Experimente escrever o nome do bairro, rua ou município.");
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setDestinationSearchError(failure instanceof Error ? failure.message : "A pesquisa de destinos está temporariamente indisponível.");
        }
      } finally {
        if (!controller.signal.aborted) setSearchBusy(false);
      }
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [destinationText, active]);

  useEffect(() => {
    if (!active || !assigned) return;
    let mounted = true;
    const updateEta = async () => {
      const current = etaInput.current;
      if (!current.driver || !current.origin) {
        if (mounted) {
          setDriverEta(null);
          setDriverApproachGeometry(null);
        }
        return;
      }
      try {
        const query = new URLSearchParams({
          originLat: String(current.driver.lat),
          originLng: String(current.driver.lon),
          destinationLat: String(current.origin.lat),
          destinationLng: String(current.origin.lon),
        });
        const response = await fetch("/api/mobility/routing/geometry?" + query.toString(), {
          credentials: "include",
          cache: "no-store",
          headers: organizationId ? { "X-Organization-Id": organizationId } : undefined,
        });
        if (!response.ok) return;
        const data = await response.json() as { route?: { durationSeconds?: number; geometry?: MobilityRoute["geometry"] } };
        const route = data.route;
        if (mounted && route && Number.isFinite(route.durationSeconds)) {
          const rideId = ride?.id ?? "";
          setDriverEta({ rideId, minutes: Math.max(1, Math.ceil(Number(route.durationSeconds) / 60)) });
          if (route.geometry?.type === "LineString" && route.geometry.coordinates.length >= 2) {
            setDriverApproachGeometry({ rideId, geometry: route.geometry });
          } else {
            setDriverApproachGeometry(null);
          }
        }
      } catch {
        // Keep the last confirmed ETA; do not invent a replacement.
      }
    };
    void updateEta();
    const timer = window.setInterval(() => void updateEta(), 30000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, [ride?.id, active, assigned]);

  const changeGroup = (next: Group) => {
    setGroup(next);
    setServiceType(choices[next][0].id);
    setRoute(null);
    setQuote(null);
    setFareByService({});
    setFareStatus("NO_ROUTE");
    setError(null);
  };

  const chooseOrigin = (place: Place) => {
    setOrigin(place);
    setOriginText(place.label);
    setOriginSuggestions([]);
    setOriginSearchError(null);
    setRoute(null);
    setQuote(null);
    setFareByService({});
    setFareStatus("NO_ROUTE");
    setError(null);
  };

  const chooseDestination = (place: Place) => {
    setDestination(place);
    setDestinationText(place.label);
    setSuggestions([]);
    setDestinationSearchError(null);
    setRoute(null);
    setQuote(null);
    setFareByService({});
    setFareStatus("NO_ROUTE");
    setError(null);
  };

  const locateMe = () => {
    if (!window.isSecureContext) {
      setLocationStatus("A localização só funciona em HTTPS. Abra markaao.com.");
      setError("A localização do telemóvel exige uma ligação segura HTTPS.");
      return;
    }
    if (!navigator.geolocation) {
      setLocationStatus("Este navegador não disponibiliza localização.");
      setError("Ative os serviços de localização do Android ou use outro navegador compatível.");
      return;
    }

    setGpsBusy(true);
    setError(null);
    setLocationStatus("A pedir autorização e a obter a sua localização…");

    let completed = false;
    const finish = () => {
      completed = true;
      setGpsBusy(false);
    };
    const applyPosition = (position: GeolocationPosition) => {
      if (completed) return;
      const { latitude, longitude, accuracy } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
        || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        finish();
        setLocationStatus("O telemóvel devolveu coordenadas inválidas. Tente novamente.");
        return;
      }
      const point = {
        lat: latitude,
        lon: longitude,
        label: "A minha localização GPS",
      };
      setOrigin(point);
      setOriginText(point.label);
      setOriginSuggestions([]);
      setRoute(null);
      setQuote(null);
      setFareByService({});
      setFareStatus("NO_ROUTE");
      setLocationStatus(
        Number.isFinite(accuracy)
          ? "Partida definida pela localização do telemóvel (precisão aproximada: " + Math.round(accuracy) + " m)."
          : "Partida definida pela localização do telemóvel.",
      );
      finish();
    };
    const fail = (geoError: GeolocationPositionError) => {
      if (completed) return;
      finish();
      if (geoError.code === geoError.PERMISSION_DENIED) {
        setLocationStatus("Permissão recusada. Ative a localização para o navegador nas definições do Android e tente novamente.");
        setError("A MARKA precisa da sua autorização para usar a localização como ponto de partida.");
      } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
        setLocationStatus("O telemóvel não conseguiu determinar a posição. Ative a localização do dispositivo e tente novamente.");
        setError("Não foi possível obter a posição atual.");
      } else {
        setLocationStatus("A localização demorou demasiado. Confirme o GPS e tente novamente num local com melhor sinal.");
        setError("O GPS não respondeu dentro do tempo esperado.");
      }
    };

    // First request: precise GPS. The browser permission prompt is triggered
    // by this explicit user action, never automatically on page load.
    navigator.geolocation.getCurrentPosition(
      applyPosition,
      (preciseError) => {
        if (completed) return;
        if (preciseError.code === preciseError.PERMISSION_DENIED) {
          fail(preciseError);
          return;
        }
        setLocationStatus("O sinal GPS está lento. A tentar localização assistida pela rede…");
        // Second request: network/Wi-Fi-assisted location for indoor or weak GPS.
        navigator.geolocation.getCurrentPosition(
          applyPosition,
          fail,
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
        );
      },
      { enableHighAccuracy: true, timeout: 18000, maximumAge: 0 },
    );
  };

  async function ensureRideThread(): Promise<string> {
    if (!ride) throw new Error("Não existe uma viagem ativa.");
    if (communicationThreadId) return communicationThreadId;
    const response = await fetch("/api/comms/threads", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contextType: "MOBILITY", contextId: ride.id }),
    });
    const data = await response.json() as { thread?: { id: string }; message?: string };
    if (!response.ok || !data.thread?.id) throw new Error(data.message || "A comunicação ainda não está disponível.");
    setCommunicationThreadId(data.thread.id);
    return data.thread.id;
  }

  async function openRideConversation() {
    if (!ride || communicationLoading) return;
    setCommunicationLoading(true);
    setCommunicationError(null);
    try {
      const threadId = await ensureRideThread();
      router.push("/app/messages?conversationId=" + encodeURIComponent(threadId));
    } catch (communicationFailure) {
      setCommunicationError(communicationFailure instanceof Error ? communicationFailure.message : "Não foi possível abrir a conversa.");
    } finally {
      setCommunicationLoading(false);
    }
  }

  async function openRideCall() {
    if (!ride || communicationLoading) return;
    setCommunicationLoading(true);
    setCommunicationError(null);
    try {
      await ensureRideThread();
      setCallPanelOpen(true);
    } catch (communicationFailure) {
      setCommunicationError(communicationFailure instanceof Error ? communicationFailure.message : "Não foi possível preparar a chamada.");
    } finally {
      setCommunicationLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!organizationId) {
      setError("Selecione uma organização ativa.");
      return;
    }
    if (!origin || !destination || !route) {
      setError("Defina a partida e o destino e aguarde o cálculo da rota.");
      return;
    }
    if (origin.lat === destination.lat && origin.lon === destination.lon) {
      setError("A partida e o destino não podem ser o mesmo local.");
      return;
    }
    if (!quote) {
      setError("A tarifa desta categoria ainda não está configurada. Não vamos apresentar um preço inventado.");
      return;
    }
    setCreating(true);
    const payload = {
      serviceType,
      quoteId: quote.quoteId,
      paymentMethod,
      ...(serviceType !== "MOTO_TAXI" && passengers !== "" ? { passengerCount: passengers } : {}),
      currency: "AOA",
      pickupLatitude: origin.lat,
      pickupLongitude: origin.lon,
      pickupAddress: origin.label,
      dropoffLatitude: destination.lat,
      dropoffLongitude: destination.lon,
      dropoffAddress: destination.label,
      safetyMode: safety,
      metadata: {
        requestSource: "MARKA_MOBILITY_LUXURY_APP",
      },
    };
    const requestFingerprint = JSON.stringify(payload);
    const storageKey = "marka:mobility:pending-ride:" + organizationId;
    let idempotencyKey: string;
    try {
      const pendingRaw = window.sessionStorage.getItem(storageKey);
      const pending = pendingRaw ? JSON.parse(pendingRaw) as { key?: string; fingerprint?: string } : null;
      idempotencyKey = pending?.fingerprint === requestFingerprint && typeof pending.key === "string"
        ? pending.key
        : "marka-ride-" + crypto.randomUUID();
      window.sessionStorage.setItem(storageKey, JSON.stringify({ key: idempotencyKey, fingerprint: requestFingerprint }));
    } catch {
      idempotencyKey = "marka-ride-" + crypto.randomUUID();
    }
    try {
      const response = await fetch("/api/mobility/rides", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
          "X-Organization-Id": organizationId,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json() as RideResponse;
      if (!response.ok || !data.ride) {
        if (data.code === "MOBILITY_FARE_QUOTE_INVALID" || data.code === "MOBILITY_FARE_QUOTE_REQUIRED") setQuoteRefreshKey((value) => value + 1);
        const message = response.status === 409 && data.message
          ? data.message
          : data.message || "Não foi possível registar o pedido. A mesma tentativa pode ser repetida sem criar uma viagem duplicada.";
        throw new Error(message);
      }
      try {
        const pendingRaw = window.sessionStorage.getItem(storageKey);
        const pending = pendingRaw ? JSON.parse(pendingRaw) as { key?: string } : null;
        if (pending?.key === idempotencyKey) window.sessionStorage.removeItem(storageKey);
      } catch {
        // A chave de idempotência é apenas um apoio local; o servidor mantém a autoridade.
      }
      setRide(data.ride);
      setConfirmedFareMinor(data.pricing?.finalFareMinor ?? (typeof data.ride.metadata?.estimatedFareMinor === "string" ? data.ride.metadata.estimatedFareMinor : null));
      setCommunicationThreadId(null);
      setCallPanelOpen(false);
      setCommunicationError(null);
      setRideMessage(data.ride.status === "NO_DRIVER_FOUND"
        ? "Não encontrámos motoristas disponíveis para esta solicitação. Pode ajustar o pedido ou tentar novamente mais tarde."
        : (data.recoveryRequired || data.orchestration?.recoveryRequired)
          ? "Pedido registado; estamos a recuperar uma etapa operacional. Não crie outro pedido."
          : "Pedido enviado aos motoristas elegíveis.");
    } catch (requestFailure) {
      setError(requestFailure instanceof Error ? requestFailure.message : "Falha ao criar o pedido.");
    } finally {
      setCreating(false);
    }
  }

  async function retryNoDriverRide() {
    if (!ride || ride.status !== "NO_DRIVER_FOUND" || !organizationId || retryingRide) return;
    setRetryingRide(true);
    setError(null);
    try {
      const response = await fetch("/api/mobility/rides/" + encodeURIComponent(ride.id), {
        method: "PATCH",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "marka-ride-retry-" + crypto.randomUUID(),
          "X-Organization-Id": organizationId,
        },
        body: JSON.stringify({ action: "RETRY_DISPATCH", safetyMode: safety }),
      });
      const data = await response.json() as RideResponse;
      if (!response.ok || !data.ride) {
        throw new Error(data.message || "Não foi possível repetir a procura de motorista.");
      }
      setRide(data.ride);
      setRideMessage(data.ride.status === "NO_DRIVER_FOUND"
        ? "Continuamos sem motoristas elegíveis. Pode tentar novamente mais tarde ou criar um novo pedido."
        : data.orchestration?.recoveryRequired
          ? "A procura foi retomada; estamos a recuperar uma etapa operacional."
          : "A procura foi retomada para a mesma viagem.");
    } catch (retryFailure) {
      setError(retryFailure instanceof Error ? retryFailure.message : "Falha ao repetir a procura.");
    } finally {
      setRetryingRide(false);
    }
  }
  const driverRating = Number(ride?.driver?.user?.rating);
  const driverName = ride?.driver?.user?.name || "Motorista MARKA";
  const driverAvatar = ride?.driver?.user?.profile?.avatarUrl;
  const vehicleName = [ride?.vehicle?.make, ride?.vehicle?.model].filter(Boolean).join(" ") || "Viatura atribuída";
  const plate = ride?.vehicle?.plateNumber || ride?.vehicle?.registrationNumber || "Matrícula a confirmar";

  return (
    <main className="fixed inset-0 z-40 h-[100dvh] overflow-hidden bg-[#09090B] text-white">
      {/* Layout invariant: the map viewport ends BEFORE the request panel starts.
          The panel never overlays the interactive map; keep these breakpoints in sync
          with the panel max-heights and desktop right-side dimensions below. */}
      <div
        data-testid="mobility-map-viewport"
        aria-label="Área interactiva do mapa"
        className={
          "absolute inset-x-0 top-0 z-0 transition-[bottom,right] duration-300 " +
          (mapPickMode
            ? "bottom-[88px] sm:bottom-[100px] "
            : sheetMinimized
              ? "bottom-[68px] sm:bottom-[80px] "
              : sheetExpanded
                ? "bottom-[min(72dvh,680px)] sm:bottom-[calc(min(72dvh,680px)+12px)] "
                : "bottom-[min(34dvh,320px)] sm:bottom-[calc(min(34dvh,320px)+12px)] ") +
          "lg:bottom-0 lg:right-[480px]"
        }
      >
        <MobilityLiveMap
          onRouteChange={onRoute}
          onRouteStatusChange={onRouteStatus}
          serviceType={serviceType}
          serviceTypes={serviceTypes}
          organizationId={organizationId}
          quoteRefreshKey={quoteRefreshKey}
          driverPoint={driver}
          driverRouteGeometry={visibleDriverApproachGeometry}
          originPoint={origin}
          destinationPoint={destination}
          mapPickMode={mapPickMode}
          onMapPointSelect={handleMapPointSelect}
        />
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-4 pt-[max(14px,env(safe-area-inset-top))] sm:px-6">
        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-label="Abrir menu"
          className="pointer-events-auto grid h-12 w-12 place-items-center rounded-full border border-amber-500/20 bg-zinc-950/80 text-lg shadow-xl backdrop-blur-xl"
        >
          <span aria-hidden="true">☰</span>
        </button>
        <div className="rounded-full border border-white/10 bg-[#09090B]/65 px-3 py-2 text-center backdrop-blur-xl">
          <p className="text-[10px] font-black tracking-[.24em]">MARKA <span className="text-[#E5B84B]">MOBILITY</span></p>
          <p className="mt-0.5 text-[8px] tracking-[.18em] text-white/40">ANGOLA · PREMIUM MOBILITY</p>
        </div>
        <Link
          href="/app/account"
          aria-label="Abrir perfil"
          className="pointer-events-auto relative grid h-12 w-12 place-items-center overflow-hidden rounded-full border border-[#E5B84B]/65 bg-[#141417] shadow-xl"
        >
          {user?.profile?.avatarUrl
            ? <img src={user.profile.avatarUrl} alt="" className="h-full w-full object-cover" />
            : <span className="text-sm font-bold text-[#E5B84B]">{name.slice(0, 1).toUpperCase()}</span>}
          {user?.isIdentityVerified && <span className="absolute bottom-0 right-0 grid h-4 w-4 place-items-center rounded-full border-2 border-[#09090B] bg-[#E5B84B] text-[8px] font-black text-[#09090B]">✓</span>}
        </Link>
      </header>

      {drawer && (
        <div className="absolute inset-0 z-50">
          <button type="button" aria-label="Fechar menu" onClick={() => setDrawer(false)} className="absolute inset-0 bg-black/65 backdrop-blur-sm" />
          <aside className="absolute inset-y-0 left-0 flex w-[min(88vw,360px)] flex-col border-r border-white/10 bg-[#101013] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black tracking-[.2em]">MARKA <span className="text-[#E5B84B]">MOBILITY</span></span>
              <button type="button" onClick={() => setDrawer(false)} className="grid h-9 w-9 place-items-center rounded-full bg-white/[.06]" aria-label="Fechar">×</button>
            </div>
            <div className="mt-9 flex items-center gap-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-[#E5B84B] bg-[#25252A]">
                {user?.profile?.avatarUrl
                  ? <img src={user.profile.avatarUrl} alt="" className="h-full w-full object-cover" />
                  : <div className="grid h-full w-full place-items-center text-lg font-semibold text-[#E5B84B]">{name.slice(0, 1).toUpperCase()}</div>}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{name}</p>
                <p className="mt-1 text-[10px] text-white/45">{user?.isIdentityVerified ? "✓ Identidade verificada" : "Conta MARKA"}</p>
              </div>
            </div>
            <nav className="mt-9 space-y-1 text-sm">
              <Link onClick={() => setDrawer(false)} href="/app/orders" className="flex min-h-12 items-center rounded-xl px-3 text-white/80 hover:bg-white/[.06]">⌁ <span className="ml-3">Histórico de viagens</span></Link>
              <Link onClick={() => setDrawer(false)} href="/app/wallet" className="flex min-h-12 items-center rounded-xl px-3 text-white/80 hover:bg-white/[.06]">◈ <span className="ml-3">Carteira MARKA</span></Link>
              <Link onClick={() => setDrawer(false)} href="/app/compliance" className="flex min-h-12 items-center rounded-xl px-3 text-white/80 hover:bg-white/[.06]">⬡ <span className="ml-3">Segurança e conformidade</span></Link>
              <Link onClick={() => setDrawer(false)} href="/app/account" className="flex min-h-12 items-center rounded-xl px-3 text-white/80 hover:bg-white/[.06]">◉ <span className="ml-3">Perfil e definições</span></Link>
            </nav>
            <div className="mt-auto rounded-2xl border border-[#E5B84B]/30 bg-[#E5B84B]/[.07] p-4">
              <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#E5B84B]">Alternar modo</p>
              <p className="mt-2 text-sm font-semibold">Modo Motorista</p>
              <p className="mt-1 text-[10px] leading-4 text-white/45">Receba pedidos e acompanhe as recolhas.</p>
              <Link href="/app/driver" className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-[#E5B84B] text-xs font-bold text-[#17130A]">Entrar no modo motorista →</Link>
            </div>
            <p className="mt-5 text-[9px] text-white/25">Powered By Magestade Pura Digital</p>
          </aside>
        </div>
      )}

      <form
        data-testid="mobility-request-panel"
        onSubmit={submit}
        className={"absolute inset-x-3 bottom-0 z-20 mx-auto w-full max-w-xl rounded-t-[28px] border border-white/[.14] bg-[linear-gradient(160deg,rgba(24,27,33,.97),rgba(8,11,16,.985))] px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-24px_80px_rgba(0,0,0,.62)] backdrop-blur-2xl transition-[max-height,transform,border-radius] duration-300 ease-out sm:inset-x-4 sm:bottom-3 sm:rounded-[30px] sm:px-6 lg:inset-x-auto lg:right-5 lg:top-36 lg:bottom-5 lg:mx-0 lg:w-[min(440px,calc(100vw-2.5rem))] lg:max-w-none lg:rounded-[28px] lg:border lg:border-white/[.14] lg:shadow-[0_24px_90px_rgba(0,0,0,.58)] " + (mapPickMode ? "max-h-[88px] overflow-hidden lg:max-h-[calc(100dvh-11rem)]" : sheetMinimized ? "max-h-[68px] overflow-hidden lg:max-h-[calc(100dvh-11rem)]" : sheetExpanded ? "max-h-[min(72dvh,680px)] overflow-y-auto overscroll-contain lg:max-h-[calc(100dvh-11rem)]" : "max-h-[min(34dvh,320px)] overflow-y-auto overscroll-contain lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto lg:overscroll-contain")}
      >
        <button
          type="button"
          aria-label={sheetMinimized ? "Restaurar painel de pedido" : sheetExpanded ? "Arrastar para baixo ou tocar para recolher o painel" : "Arrastar para cima ou tocar para expandir o painel"}
          aria-expanded={sheetExpanded}
          onPointerDown={(event) => {
            sheetDragStartYRef.current = event.clientY;
            sheetDragMovedRef.current = false;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => {
            const start = sheetDragStartYRef.current;
            sheetDragStartYRef.current = null;
            if (start === null) return;
            const delta = event.clientY - start;
            if (Math.abs(delta) > 28) {
              sheetDragMovedRef.current = true;
              if (delta > 28) {
                setSheetMinimized(true);
                setSheetExpanded(false);
              } else {
                setSheetMinimized(false);
                setSheetExpanded(true);
              }
            }
          }}
          onPointerCancel={() => { sheetDragStartYRef.current = null; }}
          onClick={() => {
            if (sheetDragMovedRef.current) {
              sheetDragMovedRef.current = false;
              return;
            }
            if (sheetMinimized) {
              setSheetMinimized(false);
              setSheetExpanded(false);
            } else {
              setSheetExpanded((value) => !value);
            }
          }}
          className={"mx-auto flex w-16 touch-none items-center justify-center rounded-full " + (sheetMinimized ? "hidden" : mapPickMode ? "mb-0 h-4" : "mb-4 h-7")}
        >
          <span className="h-1 w-10 rounded-full bg-gradient-to-r from-white/15 via-[#E5B84B]/80 to-white/15" />
        </button>
        <div className={"flex items-center justify-between gap-3 rounded-2xl border border-white/[.07] bg-white/[.025] px-3 " + (mapPickMode || sheetMinimized ? "mb-0 py-1" : "mb-4 py-2.5")}>
          <div className="flex items-center gap-2.5"><span className="relative grid h-8 w-8 place-items-center rounded-full border border-[#E5B84B]/25 bg-[#E5B84B]/[.08] text-sm text-[#E5B84B]">✦<span className="absolute inset-0 animate-pulse rounded-full border border-[#E5B84B]/20" /></span><div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#E5B84B]">MARKA Mobility</p><p className="mt-0.5 text-[10px] text-white/45">Uma viagem simples. Uma experiência superior.</p></div></div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/[.06] px-2.5 py-1 text-[8px] font-semibold tracking-wide text-emerald-200/80">{mapPickMode ? "A MARCAR NO MAPA" : "ANGOLA"}</span>
            <button type="button" onClick={() => { if (mapPickMode) { setMapPickMode(null); setSheetMinimized(false); setSheetExpanded(false); } else if (sheetMinimized) { setSheetMinimized(false); setSheetExpanded(false); } else if (sheetExpanded) { setSheetExpanded(false); } else { setSheetExpanded(true); } }} aria-expanded={!sheetMinimized && sheetExpanded} aria-label={mapPickMode ? "Cancelar selecção no mapa" : sheetMinimized ? "Restaurar painel de pedido" : sheetExpanded ? "Recolher painel para ver o mapa" : "Abrir formulário de pedido de viagem"} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#E5B84B]/30 bg-[#E5B84B]/[.08] px-3 text-[10px] font-semibold text-[#F2CF78] transition hover:border-[#E5B84B]/55 hover:bg-[#E5B84B]/[.14] lg:hidden">
              {mapPickMode ? "Cancelar" : sheetMinimized ? "Abrir pedido" : sheetExpanded ? "Ver mapa" : "Pedir viagem"} <span aria-hidden="true">{mapPickMode ? "×" : sheetMinimized ? "⌃" : sheetExpanded ? "⌄" : "⌃"}</span>
            </button>
          </div>
        </div>

        {active ? (
          <section className="pb-3" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#E5B84B]">Viagem em tempo real</p>
              <span className="rounded-full border border-[#E5B84B]/25 bg-[#E5B84B]/10 px-3 py-1.5 text-[9px] text-[#E5B84B]">{labels[ride?.status || ""] || ride?.status}</span>
            </div>
            {confirmedFareMinor && /^\d+$/.test(confirmedFareMinor) && (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-[#E5B84B]/20 bg-[#E5B84B]/[.06] px-3 py-2.5">
                <span className="text-[10px] text-white/55">Preço confirmado pela MARKA</span>
                <strong className="text-sm text-[#F2CF78]">{fmt(Number(BigInt(confirmedFareMinor)) / 100)}</strong>
              </div>
            )}
            {!assigned ? (
              <div className="mt-4 flex items-center gap-4 rounded-2xl bg-black/25 p-4">
                <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-[#E5B84B]/35 bg-[#E5B84B]/10">
                  <span className="absolute inset-0 animate-ping rounded-full border border-[#E5B84B]/50" />
                  <span className="text-xl text-[#E5B84B]">⌖</span>
                </div>
                <div>
                  <p className="text-sm font-semibold">A procurar motorista</p>
                  <p className="mt-1 text-[10px] text-white/45">O pedido está a ser enviado aos motoristas elegíveis.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-4 rounded-2xl border border-[#E5B84B]/20 bg-black/25 p-4">
                  <p className="text-base font-semibold tracking-tight">
                    {visibleDriverEta !== null ? "O seu motorista chega em " + visibleDriverEta + " min" : "O seu motorista está a caminho"}
                  </p>
                  <div className="mt-4 flex items-center gap-3">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-[#E5B84B] bg-[#25252A]">
                      {driverAvatar
                        ? <img src={driverAvatar} alt="" className="h-full w-full object-cover" />
                        : <div className="grid h-full place-items-center text-lg font-bold text-[#E5B84B]">{driverName.slice(0, 1).toUpperCase()}</div>}
                      {ride?.driver?.user?.isIdentityVerified && <span className="absolute bottom-0 right-0 grid h-4 w-4 place-items-center rounded-full border-2 border-[#09090B] bg-[#E5B84B] text-[8px] font-black text-[#09090B]">✓</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{driverName}</p>
                      <p className="mt-1 text-[10px] text-white/45">{vehicleName}</p>
                      <p className="mt-1 text-[10px] font-semibold tracking-[.12em] text-[#E5B84B]">{plate}</p>
                    </div>
                    <div className="text-right">
                      {Number.isFinite(driverRating) && driverRating > 0
                        ? <p className="text-xs font-bold text-[#E5B84B]">★ {driverRating.toFixed(2)}</p>
                        : <p className="text-[9px] text-white/35">Motorista</p>}
                      <p className="mt-1 text-[8px] text-white/30">{ride?.driver?.user?.isIdentityVerified ? "Verificado" : "Atribuído"}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void openRideCall()}
                    disabled={communicationLoading}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E5B84B]/35 bg-[#E5B84B]/[.08] text-xs font-semibold text-[#E5B84B] disabled:opacity-50"
                  >
                    <span aria-hidden="true">☎</span> Ligar
                  </button>
                  <button
                    type="button"
                    onClick={() => void openRideConversation()}
                    disabled={communicationLoading}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.04] text-xs font-semibold text-white/85 disabled:opacity-50"
                  >
                    <span aria-hidden="true">▤</span> Mensagem
                  </button>
                </div>
                {callPanelOpen && communicationThreadId && (
                  <div className="mt-3 rounded-2xl border border-[#E5B84B]/20 bg-black/25 p-3">
                    <div className="mb-3 flex items-center justify-between gap-3"><p className="text-[9px] font-semibold uppercase tracking-[.18em] text-[#E5B84B]">Chamada segura MARKA</p><button type="button" onClick={() => setCallPanelOpen(false)} className="text-xs text-white/50">Fechar</button></div>
                    <MarketplaceCallPanel threadId={communicationThreadId} />
                  </div>
                )}
              </>
            )}
            {rideMessage && <p className="mt-3 text-[10px] text-white/45">{rideMessage}</p>}
            {communicationError && <p role="alert" className="mt-2 text-[10px] text-rose-200">{communicationError}</p>}
            <Link href="/app/driver" className="mt-4 inline-flex text-[10px] text-[#E5B84B] underline">Acompanhar operações →</Link>
          </section>
        ) : (
          <>
            {ride?.status === "NO_DRIVER_FOUND" && (
              <div role="status" aria-live="polite" className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-400/[.08] p-4">
                <p className="text-sm font-semibold text-amber-200">Sem motoristas disponíveis neste momento</p>
                <p className="mt-1 text-xs leading-5 text-white/65">
                  O pedido anterior foi registado, mas nenhum motorista elegível foi encontrado. Pode alterar o destino ou a categoria e enviar um novo pedido.
                </p>
                {confirmedFareMinor && /^\d+$/.test(confirmedFareMinor) && (
                  <p className="mt-2 text-xs font-semibold text-[#F2CF78]">Preço calculado: {fmt(Number(BigInt(confirmedFareMinor)) / 100)}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={retryNoDriverRide}
                    disabled={retryingRide}
                    className="min-h-10 rounded-xl bg-[#E5B84B] px-4 text-xs font-bold text-black disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {retryingRide ? "A procurar..." : "Tentar novamente"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRide(null);
                      setRideMessage(null);
                      setError(null);
                    }}
                    className="min-h-10 rounded-xl border border-amber-300/30 px-3 text-xs font-semibold text-amber-100"
                  >
                    Fazer novo pedido
                  </button>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[.22em] text-[#E5B84B]">Reserve a sua deslocação</p>
                <h1 className="mt-1 text-xl font-semibold tracking-tight">Para onde vamos?</h1>
              </div>
              <span className="rounded-full border border-white/10 px-3 py-1.5 text-[9px] text-white/40">AOA · Kz</span>
            </div>

            <div role="tablist" aria-label="Tipo de serviço" className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/[.07] bg-black/20 p-1.5">
              {([
                { id: "EXECUTIVE", label: "Táxi" },
                { id: "MOTO", label: "Moto" },
                { id: "CARGO", label: "Carga" },
              ] as const).map((tab) => {
                const selected = tab.id !== "CARGO" && group === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      if (tab.id === "CARGO") {
                        router.push("/app/mobility/carga");
                        return;
                      }
                      changeGroup(tab.id);
                    }}
                    className={"min-h-11 rounded-[14px] border text-[11px] font-semibold transition-all duration-200 active:scale-[.98] " + (selected
                      ? "border-[#E5B84B]/65 bg-gradient-to-b from-[#E5B84B]/15 to-[#E5B84B]/[.04] text-[#F2CF78] shadow-[inset_0_1px_0_rgba(255,255,255,.08),0_5px_20px_rgba(229,184,75,.08)]"
                      : "border-transparent bg-white/[.025] text-white/50 hover:bg-white/[.06]")}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 space-y-2 rounded-2xl border border-white/[.09] bg-black/25 p-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={locateMe}
                  disabled={gpsBusy}
                  aria-label="Usar a minha localização como partida"
                  title="Usar a localização do telemóvel como partida"
                  className="grid h-11 w-[54px] shrink-0 place-items-center rounded-xl border border-[#E5B84B]/30 bg-[#E5B84B]/10 text-[#E5B84B] disabled:opacity-50"
                >
                  {gpsBusy
                    ? <span className="text-sm">…</span>
                    : <span className="flex flex-col items-center leading-none"><span className="text-base">⌖</span><span className="mt-0.5 text-[8px] font-bold tracking-wide">GPS</span></span>}
                </button>
                <button
                  type="button"
                  onClick={() => { const next = mapPickMode === "origin" ? null : "origin"; setMapPickMode(next); setSheetMinimized(next !== null); setSheetExpanded(false); }}
                  aria-pressed={mapPickMode === "origin"}
                  aria-label="Escolher ponto de partida no mapa"
                  className={"grid h-11 w-[54px] shrink-0 place-items-center rounded-xl border text-[9px] font-bold transition-colors " + (mapPickMode === "origin" ? "border-[#E5B84B] bg-[#E5B84B] text-black" : "border-white/10 bg-white/[.04] text-white/75")}
                >
                  MAPA
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[8px] uppercase tracking-[.16em] text-white/35">Partida</p>
                  <input
                    value={originText}
                    onChange={(event) => {
                      const value = event.target.value;
                      setOriginText(value);
                      setOriginSuggestions([]);
                      setOriginSearchBusy(false);
                      setOriginSearchError(null);
                      if (origin && value !== origin.label) {
                        setOrigin(null);
                        setRoute(null);
                        setQuote(null);
                        setFareByService({});
                        setFareStatus("NO_ROUTE");
                      }
                    }}
                    placeholder="GPS ou pesquisar bairro/rua"
                    aria-label="Pesquisar local de partida em Angola"
                    autoComplete="off"
                    className="h-8 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/35"
                  />
                </div>
                {originSearchBusy && originText.trim().length >= 2 && !active && <span className="pr-2 text-[9px] text-white/35">A pesquisar…</span>}
              </div>
              {locationStatus && <p className="px-2 pb-1 text-[10px] leading-4 text-[#E5B84B]" role="status" aria-live="polite">{locationStatus}</p>}
              {originSearchError && !originSearchBusy && originText.trim().length >= 2 && !active && <p className="px-2 text-[10px] leading-4 text-amber-200/80" role="status">{originSearchError}</p>}
              {originSuggestions.length > 0 && !active && (
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#101013]">
                  {originSuggestions.map((place, index) => (
                    <button key={place.label + index} type="button" onClick={() => chooseOrigin(place)} className="flex min-h-11 w-full items-center gap-3 border-b border-white/[.06] px-3 text-left text-xs text-white/80 last:border-0 hover:bg-white/[.05]">
                      <span className="text-[#E5B84B]">A</span>
                      <span className="line-clamp-2">{place.label}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 border-t border-white/[.07] pt-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[.04] text-xs text-[#E5B84B]">B</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[8px] uppercase tracking-[.16em] text-white/35">Destino</p>
                  <input
                    value={destinationText}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDestinationText(value);
                      setSuggestions([]);
                      setDestinationSearchError(null);
                      setSearchBusy(false);
                      if (destination && value !== destination.label) {
                        setDestination(null);
                        setRoute(null);
                        setQuote(null);
                        setFareByService({});
                        setFareStatus("NO_ROUTE");
                      }
                    }}
                    placeholder="Para onde vamos?"
                    aria-label="Pesquisar destino em Angola"
                    autoComplete="off"
                    className="h-8 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/35"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => { const next = mapPickMode === "destination" ? null : "destination"; setMapPickMode(next); setSheetMinimized(next !== null); setSheetExpanded(false); }}
                  aria-pressed={mapPickMode === "destination"}
                  aria-label="Escolher destino no mapa"
                  className={"grid h-10 w-[54px] shrink-0 place-items-center rounded-xl border text-[9px] font-bold transition-colors " + (mapPickMode === "destination" ? "border-[#E5B84B] bg-[#E5B84B] text-black" : "border-white/10 bg-white/[.04] text-white/75")}
                >
                  MAPA
                </button>
                {searchBusy && destinationText.trim().length >= 2 && !active && <span className="pr-2 text-[9px] text-white/35">A pesquisar…</span>}
              </div>
              {destinationSearchError && !searchBusy && destinationText.trim().length >= 2 && !active && <p className="rounded-lg border border-amber-300/15 bg-amber-300/[.05] px-3 py-2 text-[10px] leading-4 text-amber-100/80" role="status">{destinationSearchError}</p>}
              {suggestions.length > 0 && destinationText.trim().length >= 2 && !active && (
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#101013]">
                  {suggestions.map((place, index) => (
                    <button key={place.label + index} type="button" onClick={() => chooseDestination(place)} className="flex min-h-11 w-full items-center gap-3 border-b border-white/[.06] px-3 text-left text-xs text-white/80 last:border-0 hover:bg-white/[.05]">
                      <span className="text-[#E5B84B]">B</span>
                      <span className="line-clamp-2">{place.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {!searchBusy && !destinationSearchError && suggestions.length === 0 && destinationText.trim().length >= 2 && !active && !destination && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5B84B]/15 bg-[#E5B84B]/[.045] px-3 py-2.5">
                  <p className="min-w-0 text-[10px] leading-4 text-white/65">
                    Não encontrámos esse lugar na pesquisa. Pode marcar o destino directamente no mapa.
                  </p>
                  <button
                    type="button"
                    onClick={() => { setMapPickMode("destination"); setSheetMinimized(true); setSheetExpanded(false); }}
                    className="shrink-0 rounded-lg border border-[#E5B84B]/40 bg-[#E5B84B]/10 px-3 py-2 text-[9px] font-bold text-[#F2CF78]"
                  >
                    Marcar no mapa
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
              {list.map((item) => {
                const itemQuote = item.id === serviceType ? quote : fareByService[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setServiceType(item.id);
                      setQuote(fareByService[item.id] ?? null);
                      setFareStatus(fareByService[item.id] ? "AVAILABLE" : fareByService[item.id] === null ? "TARIFF_NOT_CONFIGURED" : "NO_ROUTE");
                      setError(null);
                    }}
                    aria-pressed={serviceType === item.id}
                    className={"group flex min-w-[154px] flex-col items-center rounded-[22px] border p-3.5 text-center transition-all duration-300 active:scale-[.98] " + (serviceType === item.id
                      ? "border-[#E5B84B]/65 bg-[linear-gradient(145deg,rgba(229,184,75,.14),rgba(229,184,75,.035)_58%,rgba(255,255,255,.015))] shadow-[0_12px_34px_rgba(229,184,75,.09),inset_0_1px_0_rgba(255,255,255,.10)]"
                      : "border-white/[.08] bg-white/[.018] hover:border-white/20 hover:bg-white/[.04]")}
                  >
                    <VehicleArt kind={item.icon} />
                    <span className="mt-2 text-[11px] font-semibold">{item.title}</span>
                    <span className="mt-1 min-h-7 text-[9px] leading-4 text-white/40">{item.detail}</span>
                    <span className="mt-2 text-[9px] text-white/55">
                      {route ? Math.max(1, Math.round(route.durationSeconds / 60)) + " min de viagem" : "Tempo após rota"}
                    </span>
                    <span className="mt-1 text-xs font-bold text-[#E5B84B]">
                      {itemQuote ? fmt(itemQuote.totalAOA) : fareByService[item.id] === null || (item.id === serviceType && fareStatus === "TARIFF_NOT_CONFIGURED") ? "Tarifa pendente" : "Calcular preço"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-white/[.09] bg-[linear-gradient(110deg,rgba(255,255,255,.045),rgba(255,255,255,.015))] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,.035)]">
              <div>
                <p className="text-[8px] uppercase tracking-[.16em] text-white/35">Distância · duração rodoviária</p>
                <p className="mt-1 text-xs font-semibold">{route
                  ? (route.distanceMeters / 1000).toFixed(1) + " km · " + Math.max(1, Math.round(route.durationSeconds / 60)) + " min"
                  : "A aguardar rota OSRM"}</p>
              </div>
              <div className="text-right">
                <p className="text-[8px] uppercase tracking-[.16em] text-white/35">Preço final</p>
                <p className="mt-1 text-sm font-bold text-[#E5B84B]">{quote ? fmt(quote.totalAOA) : fareStatus === "TARIFF_NOT_CONFIGURED" ? "Tarifa pendente" : "—"}</p>
              </div>
            </div>

            {group !== "MOTO" && (
              <div className="mt-3 flex items-center justify-between gap-3">
                <label htmlFor="marka-passengers" className="text-[10px] text-white/55">Passageiros (opcional)</label>
                <input
                  id="marka-passengers"
                  type="number"
                  min={1}
                  max={4}
                  value={passengers}
                  placeholder="1"
                  onChange={(event) => {
                    const value = event.target.value;
                    setPassengers(value === "" ? "" : Math.max(1, Math.min(4, Number(value) || 1)));
                  }}
                  className="w-20 rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-center text-xs text-white"
                />
              </div>
            )}

            <div className="mt-3 rounded-2xl border border-white/[.08] bg-black/20 p-3">
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[.16em] text-white/45">Forma de pagamento</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={paymentMethod === "CASH"} onClick={() => setPaymentMethod("CASH")} className="rounded-xl border border-[#E5B84B]/55 bg-[#E5B84B]/[.09] px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5B84B]">
                  <p className="text-[11px] font-bold text-[#F2CF78]">Dinheiro</p>
                  <p className="mt-1 text-[9px] leading-4 text-white/50">Paga directamente ao motorista no fim da viagem</p>
                  <span className="mt-2 inline-flex rounded-full bg-[#E5B84B]/15 px-2 py-1 text-[8px] font-semibold text-[#F2CF78]">Disponível</span>
                </button>
                <button type="button" disabled aria-disabled="true" className="rounded-xl border border-white/[.08] bg-white/[.02] px-3 py-3 text-left opacity-60 cursor-not-allowed">
                  <p className="text-[11px] font-bold text-white/65">Eletrónico</p>
                  <p className="mt-1 text-[9px] leading-4 text-white/40">Pagamento integrado dentro da MARKA</p>
                  <span className="mt-2 inline-flex rounded-full border border-white/10 px-2 py-1 text-[8px] font-semibold text-white/45">Em integração</span>
                </button>
              </div>
              <p className="mt-2 text-[9px] leading-4 text-white/35">O pagamento eletrónico só será activado quando o prestador confirmar a cobrança e a liquidação de forma segura.</p>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <label htmlFor="marka-safety" className="text-[10px] text-white/50">Proteção da viagem</label>
              <select
                id="marka-safety"
                value={safety}
                onChange={(event) => setSafety(event.target.value)}
                className="rounded-lg border border-white/10 bg-[#09090B] px-3 py-2 text-[10px] text-white"
              >
                <option value="STANDARD">Padrão</option>
                <option value="TRUSTED">Contacto de confiança</option>
                <option value="CHILD">Menor · reforçada</option>
              </select>
            </div>

            {error && <p role="alert" className="mt-3 rounded-lg border border-rose-300/20 bg-rose-300/[.05] p-3 text-[10px] text-rose-100">{error}</p>}
            {route && !quote && fareStatus === "TARIFF_NOT_CONFIGURED" && (
              <div role="status" className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-3 text-[10px] leading-5 text-amber-100/90">
                <strong className="block text-amber-100">Tarifa ainda não disponível</strong>
                A rota foi calculada, mas a tabela oficial desta categoria ainda não está configurada pela MARKA. O pedido fica temporariamente bloqueado para não apresentar um preço inventado. Tente outra categoria ou volte mais tarde.
              </div>
            )}

            <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-white/10 bg-[#0D0D10]/95 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_30px_rgba(0,0,0,.35)] backdrop-blur-xl">
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[10px] font-medium text-white/65" role="status" aria-live="polite">
                    <span className={"h-2 w-2 shrink-0 rounded-full " + (routeStatus.state === "ready" ? "bg-emerald-400" : routeStatus.state === "error" ? "bg-rose-400" : routeStatus.state === "calculating" ? "animate-pulse bg-amber-300" : "bg-white/30")} />
                    <span className="truncate">{!origin ? "Defina a partida pelo GPS ou pesquise um local." : !destination ? (destinationText.trim() ? "Escolha um destino na lista de resultados." : "Pesquise e selecione o destino.") : routeStatus.message}</span>
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[8px] uppercase tracking-[.14em] text-white/35">Preço</p>
                  <p className="text-sm font-extrabold text-[#F2CF78]">{quote ? fmt(quote.totalAOA) : fareStatus === "TARIFF_NOT_CONFIGURED" ? "Pendente" : "—"}</p>
                </div>
              </div>
              <button
                type="submit"
                disabled={!route || !quote || creating}
                className="flex min-h-14 w-full items-center justify-center rounded-2xl border border-[#F5D98D]/40 bg-[linear-gradient(110deg,#F5D98D_0%,#E5B84B_48%,#C99632_100%)] px-4 text-[13px] font-extrabold tracking-[.01em] text-[#09090B] shadow-[0_12px_34px_rgba(229,184,75,.22),inset_0_1px_0_rgba(255,255,255,.45)] transition-all duration-200 hover:brightness-110 hover:shadow-[0_16px_42px_rgba(229,184,75,.28)] active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {creating ? "A enviar pedido…" : !origin ? "Defina a partida" : !destination ? "Selecione o destino" : routeStatus.state === "calculating" ? "A calcular rota…" : routeStatus.state === "error" ? "Rota indisponível" : route && !quote && fareStatus === "TARIFF_NOT_CONFIGURED" ? "Tarifa pendente" : serviceType === "MOTO_TAXI" ? "Pedir moto-táxi" : "Pedir táxi"}
              </button>
              <p className="mt-2 text-center text-[8px] text-white/35">O pedido só é ativado depois de rota válida e tarifa confirmada pelo servidor.</p>
            </div>
          </>
        )}
      </form>
    </main>
  );
}
