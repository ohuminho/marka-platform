import { NextResponse } from "next/server";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { prisma } from "@/database/client/prisma";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(_request: Request, context: { params: Promise<{ vendorId: string }> }) {
  const auth = await authorizeAdminPermission("ADMIN_VENDORS_READ");
  if ("error" in auth) return auth.error;
  const { vendorId } = await context.params;
  if (!vendorId || vendorId.length > 128) {
    return NextResponse.json({ message: "Identificador empresarial inválido." }, { status: 400, headers: NO_STORE });
  }

  try {
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: {
        id: true, name: true, businessType: true, phone: true, country: true,
        status: true, verified: true, createdAt: true, updatedAt: true,
        owner: {
          select: {
            id: true, name: true, email: true, status: true, role: true,
            emailVerifiedAt: true, phoneVerifiedAt: true, lastLoginAt: true, createdAt: true,
            profile: { select: { displayName: true, phone: true, countryCode: true, locale: true } },
          },
        },
        organization: { select: { id: true, name: true, slug: true, type: true, status: true } },
        store: {
          select: {
            id: true, name: true, description: true, location: true, status: true, rating: true, createdAt: true,
            products: { orderBy: { createdAt: "desc" }, take: 20, select: { id: true, name: true, sku: true, price: true, currency: true, stock: true, status: true, createdAt: true } },
          },
        },
        financialInstruments: {
          orderBy: { createdAt: "desc" }, take: 10,
          select: { id: true, type: true, status: true, provider: true, displayName: true, maskedValue: true, currency: true, verifiedAt: true, createdAt: true },
        },
        settlements: {
          orderBy: { createdAt: "desc" }, take: 12,
          select: { id: true, amountMinor: true, currency: true, status: true, periodStart: true, periodEnd: true, providerReference: true, createdAt: true },
        },
        commissions: {
          orderBy: { createdAt: "desc" }, take: 12,
          select: { id: true, amountMinor: true, currency: true, rateBps: true, status: true, orderId: true, createdAt: true },
        },
        transactions: {
          orderBy: { createdAt: "desc" }, take: 12,
          select: { id: true, reference: true, type: true, direction: true, status: true, amountMinor: true, currency: true, createdAt: true },
        },
      },
    });
    if (!vendor) return NextResponse.json({ message: "Empresa ou vendedor não encontrado." }, { status: 404, headers: NO_STORE });

    const [orderItems, auditHistory, securityHistory] = await Promise.all([
      prisma.orderItem.findMany({
        where: { vendorId },
        orderBy: { createdAt: "desc" }, take: 20,
        select: { id: true, quantity: true, unitPrice: true, subtotal: true, createdAt: true, product: { select: { name: true } }, order: { select: { id: true, status: true, total: true, currency: true, createdAt: true } } },
      }),
      prisma.auditLog.findMany({
        where: { entityId: vendorId },
        orderBy: { createdAt: "desc" }, take: 15,
        select: { id: true, action: true, actorType: true, createdAt: true, metadata: true, actor: { select: { name: true, email: true } } },
      }),
      prisma.securityEvent.findMany({
        where: { actorUserId: vendor.owner.id },
        orderBy: { createdAt: "desc" }, take: 8,
        select: { id: true, type: true, severity: true, createdAt: true },
      }),
    ]);

    const { financialInstruments, settlements, commissions, transactions, store, ...identity } = vendor;
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      identity,
      store: store ? {
        ...store, rating: Number(store.rating),
        products: store.products.map(product => ({ ...product, price: Number(product.price) })),
      } : null,
      activity: {
        orderItems: orderItems.map(item => ({
          ...item, unitPrice: Number(item.unitPrice), subtotal: Number(item.subtotal),
          order: { ...item.order, total: Number(item.order.total) },
        })),
        financialInstruments,
        settlements: settlements.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
        commissions: commissions.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
        transactions: transactions.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
        auditHistory, securityHistory,
      },
    }, { headers: NO_STORE });
  } catch (error) {
    console.error("[MARKA_ADMIN_VENDOR_DETAIL]", error);
    return NextResponse.json({ message: "Não foi possível carregar a ficha empresarial." }, { status: 503, headers: NO_STORE });
  }
}
