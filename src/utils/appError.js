export function appError(status, message) {
  return Object.assign(new Error(message), { status });
}
