export const assessmentPaths = {
  home: '/evaluations',
  attempt: (id: string) => `/evaluations/attempts/${id}`,
  statistics: '/evaluations/statistics',
};
