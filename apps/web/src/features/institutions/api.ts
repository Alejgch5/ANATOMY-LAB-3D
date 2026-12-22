import type {
  CourseSummary,
  CourseWriteRequest,
  Institution,
  InstitutionInvitation,
  InstitutionRole,
  InstitutionStatistics,
} from '@anatomy-lab/api-client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { useSession } from '../authentication/hooks';
import { courseKeys } from '../courses/api';

export const institutionKeys = {
  all: ['institutions'] as const,
  mine: ['institutions', 'mine'] as const,
  myInvitations: ['institutions', 'my-invitations'] as const,
  institution: (id: string) => ['institutions', id] as const,
  detail: (id: string) => ['institutions', id, 'detail'] as const,
  members: (id: string, filters: MemberFilters) =>
    ['institutions', id, 'members', filters] as const,
  invitations: (id: string) => ['institutions', id, 'invitations'] as const,
  courses: (id: string) => ['institutions', id, 'courses'] as const,
  statistics: (id: string) => ['institutions', id, 'statistics'] as const,
};

export interface MemberFilters {
  role: InstitutionRole | '';
  search: string;
  page: number;
}

export const MEMBERS_PAGE_SIZE = 20;

/** Instituciones de las que soy miembro, con mis roles en cada una. */
export function useMyInstitutions() {
  const { isAuthenticated } = useSession();
  return useQuery<Institution[]>({
    queryKey: institutionKeys.mine,
    queryFn: () => unwrap(apiClient.GET('/api/v1/institutions/')),
    enabled: isAuthenticated,
  });
}

export function useInstitution(id: string) {
  return useQuery<Institution>({
    queryKey: institutionKeys.detail(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/institutions/{institution_id}/', {
          params: { path: { institution_id: id } },
        }),
      ),
    enabled: id !== '',
  });
}

export function useMembers(id: string, filters: MemberFilters) {
  return useQuery({
    queryKey: institutionKeys.members(id, filters),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/institutions/{institution_id}/members/', {
          params: {
            path: { institution_id: id },
            query: {
              page: filters.page,
              page_size: MEMBERS_PAGE_SIZE,
              ...(filters.role ? { role: filters.role } : {}),
              ...(filters.search ? { search: filters.search } : {}),
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useMemberActions(id: string) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: institutionKeys.institution(id) });
    void queryClient.invalidateQueries({ queryKey: courseKeys.institutionTeachers(id) });
  };
  return {
    setRoles: useMutation({
      mutationFn: ({ userId, roles }: { userId: string; roles: InstitutionRole[] }) =>
        unwrap(
          apiClient.PATCH('/api/v1/institutions/{institution_id}/members/{user_id}/', {
            params: { path: { institution_id: id, user_id: userId } },
            body: { roles },
          }),
        ),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (userId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/institutions/{institution_id}/members/{user_id}/', {
            params: { path: { institution_id: id, user_id: userId } },
          }),
        ),
      onSuccess: refresh,
    }),
  };
}

export function useInstitutionInvitations(id: string) {
  return useQuery<InstitutionInvitation[]>({
    queryKey: institutionKeys.invitations(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/institutions/{institution_id}/invitations/', {
          params: { path: { institution_id: id } },
        }),
      ),
  });
}

export function useInvitationActions(id: string) {
  const queryClient = useQueryClient();
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: institutionKeys.invitations(id) });
  return {
    invite: useMutation({
      mutationFn: (body: { email: string; role: InstitutionRole }) =>
        unwrap(
          apiClient.POST('/api/v1/institutions/{institution_id}/invitations/', {
            params: { path: { institution_id: id } },
            body,
          }),
        ),
      onSuccess: refresh,
    }),
    revoke: useMutation({
      mutationFn: (invitationId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/institutions/{institution_id}/invitations/{invitation_id}/', {
            params: { path: { institution_id: id, invitation_id: invitationId } },
          }),
        ),
      onSuccess: refresh,
    }),
  };
}

export function useInstitutionCourses(id: string, enabled = true) {
  return useQuery<CourseSummary[]>({
    queryKey: institutionKeys.courses(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/institutions/{institution_id}/courses/', {
          params: { path: { institution_id: id } },
        }),
      ),
    enabled: enabled && id !== '',
  });
}

export function useCreateCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ institutionId, body }: { institutionId: string; body: CourseWriteRequest }) =>
      unwrap(
        apiClient.POST('/api/v1/institutions/{institution_id}/courses/', {
          params: { path: { institution_id: institutionId } },
          body,
        }),
      ),
    onSuccess: (course: CourseSummary) => {
      void queryClient.invalidateQueries({ queryKey: courseKeys.mine });
      void queryClient.invalidateQueries({
        queryKey: institutionKeys.institution(course.institution.id),
      });
    },
  });
}

export function useInstitutionStatistics(id: string) {
  return useQuery<InstitutionStatistics>({
    queryKey: institutionKeys.statistics(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/institutions/{institution_id}/statistics/', {
          params: { path: { institution_id: id } },
        }),
      ),
  });
}

/** Invitaciones pendientes dirigidas a mi correo (solo con el correo verificado). */
export function useMyInvitations(enabled: boolean) {
  return useQuery<InstitutionInvitation[]>({
    queryKey: institutionKeys.myInvitations,
    queryFn: () => unwrap(apiClient.GET('/api/v1/institutions/invitations/')),
    enabled,
  });
}

export function useAnswerInvitation() {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: institutionKeys.myInvitations });
    void queryClient.invalidateQueries({ queryKey: institutionKeys.mine });
    void queryClient.invalidateQueries({ queryKey: courseKeys.mine });
  };
  return {
    accept: useMutation({
      mutationFn: (invitationId: string) =>
        unwrap(
          apiClient.POST('/api/v1/institutions/invitations/{invitation_id}/accept/', {
            params: { path: { invitation_id: invitationId } },
          }),
        ),
      onSuccess: refresh,
    }),
    decline: useMutation({
      mutationFn: (invitationId: string) =>
        unwrap(
          apiClient.POST('/api/v1/institutions/invitations/{invitation_id}/decline/', {
            params: { path: { invitation_id: invitationId } },
          }),
        ),
      onSuccess: refresh,
    }),
  };
}

/** Descarga el informe agregado de la institución (CSV; ADR 0050). */
export async function downloadInstitutionReport(institutionId: string): Promise<void> {
  const blob = await unwrap(
    apiClient.GET('/api/v1/institutions/{institution_id}/report.csv', {
      params: { path: { institution_id: institutionId } },
      parseAs: 'blob',
    }),
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `informe-${institutionId}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
