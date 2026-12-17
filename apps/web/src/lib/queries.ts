import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateResourceRequest } from "@recall/shared";
import { api, type ListParams, type SearchParams } from "./api";

export const useResources = (params: ListParams) =>
  useQuery({ queryKey: ["resources", params], queryFn: () => api.listResources(params), placeholderData: keepPreviousData });

export const useResource = (id: string | undefined) =>
  useQuery({ queryKey: ["resource", id], queryFn: () => api.getResource(id!).then((r) => r.resource), enabled: !!id });

export const useSearch = (params: SearchParams) =>
  useQuery({
    queryKey: ["search", params],
    queryFn: () => api.search(params),
    enabled: params.q.trim().length > 0,
    placeholderData: keepPreviousData,
  });

export const useTags = () => useQuery({ queryKey: ["tags"], queryFn: () => api.tags().then((r) => r.tags) });
export const useStats = () => useQuery({ queryKey: ["stats"], queryFn: api.stats });
export const useSearchStatus = () => useQuery({ queryKey: ["searchStatus"], queryFn: api.searchStatus, staleTime: 10_000 });

function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all(["resources", "resource", "search", "tags", "stats", "searchStatus"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
}

export function useCreateResource() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: (body: CreateResourceRequest) => api.createResource(body), onSuccess: invalidate });
}

export function useUpdateResource(id: string) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: Parameters<typeof api.updateResource>[1]) => api.updateResource(id, body),
    onSuccess: invalidate,
  });
}

export function useDeleteResource() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: (id: string) => api.deleteResource(id), onSuccess: invalidate });
}

export function useRenameTag() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: (v: { tag: string; name: string }) => api.renameTag(v.tag, v.name), onSuccess: invalidate });
}

export function useDeleteTag() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: (tag: string) => api.deleteTag(tag), onSuccess: invalidate });
}

export function useReindex() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: api.reindex, onSuccess: invalidate });
}
