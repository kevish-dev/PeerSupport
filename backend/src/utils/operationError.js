export const operationError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
