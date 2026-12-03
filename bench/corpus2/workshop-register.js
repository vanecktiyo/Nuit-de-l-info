function indexRegistration(register, registration) {
  if (registration.status !== 'confirmed') {
    return register;
  }

  const attendee = {
    id: registration.id,
    name: registration.attendeeName,
    sessionDate: registration.sessionDate,
  };
  const { workshopCode } = registration;
  const roster = register.get(workshopCode);
  register.set(workshopCode, roster ? [...roster, attendee] : [attendee]);

  return register;
}

function buildWorkshopRegister(seasonRegistrations) {
  return seasonRegistrations.reduce(indexRegistration, new Map());
}

module.exports = { buildWorkshopRegister };
