export class EnvStencilError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "EnvStencilError";
    this.code = code;
  }
}

export function quotedPath(value) {
  return JSON.stringify(String(value));
}

export function ioFailure(action, label, target, cause) {
  return new EnvStencilError(
    "IO_ERROR",
    `unable to ${action} ${label}: ${quotedPath(target)}`,
    { cause },
  );
}
