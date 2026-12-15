// Entry point for the sandboxed preload script: only the operation names, none of the code behind them
// (the core reads YAML and so on, and a sandboxed preload cannot load Node modules).
export { PROJECT_OPERATION_NAMES } from './ops';
export { APP_OPERATION_NAMES } from './app-ops';
