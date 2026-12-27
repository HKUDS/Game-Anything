// Three input slots per observation at the maximum 32-frame seat budget.
// No JSON request can opt itself into the private recorded-route allowance.
export const historyLimit=96;
export const recordedGuest=Symbol('recorded independent player attempt');
