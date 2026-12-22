import {
  IconClock,
  IconPhone,
  IconShield,
  IconStore,
  IconTruck,
} from "../ui/Icons";

const STATUS_META = {
  sent: { label: "Sent", cls: "badge-warn" },
  confirmed: { label: "Confirmed", cls: "badge-blue" },
  preparing: { label: "Preparing", cls: "badge-blue" },
  ready: { label: "Ready", cls: "badge-ok" },
  delivered: { label: "Delivered", cls: "badge-ok" },
  cancelled: { label: "Cancelled", cls: "badge-alert" },
};

const NEXT_STATUS_META = {
  sent: { next: "confirmed", label: "Confirmed" },
  confirmed: { next: "preparing", label: "Preparing" },
  preparing: { next: "ready", label: "Ready" },
  ready: { next: "delivered", label: "Delivered" },
};

function formatUpdatedAt(value) {
  if (!value || typeof value !== "string") return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  try {
    return parsed.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

export default function PharmacyOrderList({
  orders = [],
  pharmacies = [],
  updatingOrderId,
  orderErrors,
  onAdvanceOrder,
}) {
  if (!Array.isArray(orders) || orders.length === 0) {
    return null;
  }

  return (
    <div style={{ marginTop: 18 }}>
      <p className="section-label">Test Pharmacy Orders</p>
      <section className="panel-tight" aria-label="Test Pharmacy Orders">
        {orders.map((order) => {
          const statusMeta = STATUS_META[order.status] || STATUS_META.sent;
          const nextMeta = NEXT_STATUS_META[order.status] || null;
          const matchedPharmacy = pharmacies.find((p) => p.id === order.pharmacy_id);
          const phone = matchedPharmacy?.phone || "";
          const isUpdating = updatingOrderId === order.id;
          const errorMessage = orderErrors?.[order.id] || "";
          const updatedLabel = formatUpdatedAt(order.updated_at || order.created_at);
          const fulfillmentLabel =
            order.fulfillment === "pickup" ? "Caregiver Pickup" : "Delivery";

          return (
            <article key={order.id} className="list-item order-card notice-enter">
              <div className="order-top">
                <span className="order-demo-label">
                  <IconShield size={14} />
                  Test Order (Demo)
                </span>
                <span className={`badge ${statusMeta.cls}`}>
                  {statusMeta.label}
                </span>
              </div>

              <div className="order-pharmacy-row">
                <div className="order-pharmacy-info">
                  <p className="item-title order-pharmacy-name">
                    <IconStore size={17} />
                    <span>{order.pharmacy_name}</span>
                  </p>
                  <p className="order-fulfillment">
                    <IconTruck size={15} />
                    <span>{fulfillmentLabel}</span>
                    {updatedLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <IconClock size={14} />
                        <span className="tabular">Updated {updatedLabel}</span>
                      </>
                    )}
                  </p>
                </div>

                {phone && (
                  <a
                    href={`tel:${phone.replace(/\s+/g, "")}`}
                    className="btn btn-secondary btn-compact"
                  >
                    <IconPhone size={15} />
                    Call
                  </a>
                )}
              </div>

              <p className="order-meds">
                <strong>Medicines:</strong> {order.medicines.join(", ")}
              </p>

              {order.notes && (
                <p className="item-note">
                  <strong>Note:</strong> {order.notes}
                </p>
              )}

              {order.status_note && (
                <p className="item-note order-status-note">
                  {order.status_note}
                </p>
              )}

              {errorMessage && (
                <div className="panel-alert order-error" role="alert">
                  <p className="alert-body" style={{ fontSize: "0.9rem" }}>
                    {errorMessage}
                  </p>
                </div>
              )}

              {nextMeta && (
                <div className="order-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-simulate"
                    disabled={isUpdating}
                    onClick={() => onAdvanceOrder(order)}
                  >
                    {isUpdating
                      ? "Updating status..."
                      : `Simulate Partner Update (→ ${nextMeta.label})`}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
