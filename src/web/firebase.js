/** Firebase is only part of the phone app. On web, usage goes to Nexus alone. */
const nothing = async () => {};
export const getAnalytics = () => ({});
export const logEvent = nothing;
export const setUserId = nothing;
export const setUserProperties = nothing;
export const setUserProperty = nothing;
export const setAnalyticsCollectionEnabled = nothing;
export const resetAnalyticsData = nothing;
export const logScreenView = nothing;
export default getAnalytics;
