// Destinations confirmed for the selector but not yet priced. Only these directions are listed.
const awaitingFares = [
  ["Hall", ["Market","SUB"]],
  ["ICT", ["SUB","Road 7 Gate","Market"]],
  ["Int’l School", ["Road 7 Gate","SUB","ICT"]],
  ["Market", ["Road 1 Gate","ICT","Hall"]],
  ["Ojaja", ["Hall"]],
  ["PG College", ["Road 7 Gate","SUB","Market"]],
  ["Religious Grounds", ["Market","Ojaja"]],
  ["Road 1 Gate", ["SUB","Market"]],
  ["Road 7 Gate", ["ICT","Int’l School"]],
  ["SUB", ["Road 1 Gate"]],
] as const;

export type PendingDestination = { origin: string; destination: string };

export function pendingDestinations(bookable: readonly PendingDestination[]): PendingDestination[] {
  const priced = new Set(bookable.map(route => JSON.stringify([route.origin, route.destination])));
  return awaitingFares.flatMap(([origin, destinations]) => destinations
    .filter(destination => !priced.has(JSON.stringify([origin, destination])))
    .map(destination => ({ origin, destination })));
}
