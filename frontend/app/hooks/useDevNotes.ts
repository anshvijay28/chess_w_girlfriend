"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createDevNote,
  deleteDevNote,
  listDevNotes,
  listSentDevNotes,
  sendDevNoteFromAnisha,
  updateDevNote,
  type DevNoteCategory,
} from "@/lib/api";
import { useAuth } from "./useAuth";

const DEV_NOTES_KEY = ["dev-notes"] as const;
const SENT_NOTES_KEY = ["dev-notes", "sent"] as const;

export function useDevNotes() {
  const { player } = useAuth();
  const queryClient = useQueryClient();
  const isAnsh = player?.slug === "ansh";

  const query = useQuery({
    queryKey: DEV_NOTES_KEY,
    queryFn: listDevNotes,
    enabled: isAnsh,
    staleTime: 10 * 1000,
    refetchInterval: isAnsh ? 10 * 1000 : false,
    refetchOnWindowFocus: true,
  });

  const createMutation = useMutation({
    mutationFn: ({
      content,
      category,
    }: {
      content: string;
      category: DevNoteCategory;
    }) => createDevNote(content, category),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DEV_NOTES_KEY });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      noteId,
      patch,
    }: {
      noteId: string;
      patch: { content?: string; category?: DevNoteCategory; done?: boolean };
    }) => updateDevNote(noteId, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DEV_NOTES_KEY });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (noteId: string) => deleteDevNote(noteId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DEV_NOTES_KEY });
    },
  });

  return {
    notes: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    createNote: createMutation.mutateAsync,
    updateNote: updateMutation.mutateAsync,
    deleteNote: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
  };
}

export function useAnishaSentNotes() {
  const { player } = useAuth();
  const queryClient = useQueryClient();
  const isAnisha = player?.slug === "anisha";

  const query = useQuery({
    queryKey: SENT_NOTES_KEY,
    queryFn: listSentDevNotes,
    enabled: isAnisha,
    staleTime: 10 * 1000,
    refetchOnWindowFocus: true,
  });

  const sendMutation = useMutation({
    mutationFn: ({
      content,
      category,
    }: {
      content: string;
      category: DevNoteCategory;
    }) => sendDevNoteFromAnisha(content, category),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SENT_NOTES_KEY });
    },
  });

  return {
    sentNotes: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    sendNote: sendMutation.mutateAsync,
    isSending: sendMutation.isPending,
  };
}
