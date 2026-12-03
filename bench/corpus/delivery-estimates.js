function estimateShipments(shipments, service) {
  const estimates = [];

  for (const shipment of shipments) {
    const handlingCents = service.surcharges.reduce(
      (total, surcharge) => total + surcharge.cents,
      0,
    );

    const { lengthCm, widthCm, heightCm } = shipment;
    const volumeCm3 = lengthCm * widthCm * heightCm;
    const actualKg = shipment.weightGrams / 1000;
    const volumetricKg = volumeCm3 / service.cubicCmPerKg;
    const billableKg = Math.max(1, Math.ceil(Math.max(actualKg, volumetricKg)));

    estimates.push({
      reference: shipment.reference,
      billableKg,
      totalCents: service.baseCents + handlingCents + billableKg * service.perKgCents,
    });
  }

  return estimates;
}

module.exports = { estimateShipments };
