export const billingPaths = {
  plans: '/plans',
  subscription: '/app/subscription',
  simulated: (id: string) => `/billing/simulated/${id}`,
};
