import { ROUTES, type AnswerSummary, type RealtimeTokenResponse } from "@lokale/contracts";
import type { Repository } from "../repository";
import { createRealtimeClient, type RealtimeClient } from "./event-source";
import { httpRequest } from "./http-request";
import { LIST_PAGE_SIZE, type ListPageQuery } from "@lokale/contracts";

function pageParams({ cursor, limit = LIST_PAGE_SIZE }: ListPageQuery = {}) {
  return { cursor, limit: String(limit) };
}

let realtime: RealtimeClient | undefined;

export function closeRealtime(): void {
  realtime?.close();
  realtime = undefined;
}

export const httpRepository: Repository = {
  findSimilarAnswers: (query) => httpRequest(ROUTES.findSimilarAnswers, { query }),
  async summarizeAnswers(body) {
    return await httpRequest<AnswerSummary | undefined>(ROUTES.summarizeAnswers, { body }) ?? null;
  },
  listPopular: (query) => httpRequest(ROUTES.listPopular, { query }),
  listAvailableLocals: (city) => httpRequest(ROUTES.listAvailableLocals, { query: { city } }),
  askQuestion: (body) => httpRequest(ROUTES.askQuestion, { body, retryNetwork: true }),
  listMyQuestions: () => httpRequest(ROUTES.listMyQuestions),
  pageMyQuestions: (query) => httpRequest(ROUTES.listMyQuestions, { query: { ...pageParams(query), status: query?.status } }),
  getMyQuestionStats: () => httpRequest(ROUTES.getMyQuestionStats),
  getQuestionThread: (id) => httpRequest(ROUTES.getQuestionThread, { id }),
  rateAnswer: ({ answerId: id, ...body }) => httpRequest(ROUTES.rateAnswer, { id, body, retryNetwork: true }),
  likeAnswer: (id) => httpRequest(ROUTES.likeAnswer, { id, retryNetwork: true }),
  getInbox: () => httpRequest(ROUTES.getInbox),
  submitAnswer: (body) => httpRequest(ROUTES.submitAnswer, { body, retryNetwork: true }),
  declineAssignment: (id) => httpRequest(ROUTES.declineAssignment, { id, retryNetwork: true }),
  listMyArchive: () => httpRequest(ROUTES.listMyArchive),
  pageMyArchive: (query) => httpRequest(ROUTES.listMyArchive, { query: pageParams(query) }),
  updateAnswer: (id, body) => httpRequest(ROUTES.updateAnswer, { id, body, retryNetwork: true }),
  listOpenPool: () => httpRequest(ROUTES.listOpenPool),
  pageOpenPool: (query) => httpRequest(ROUTES.listOpenPool, { query: pageParams(query) }),
  answerFromPool: ({ questionId: id, ...body }) => httpRequest(ROUTES.answerFromPool, { id, body, retryNetwork: true }),
  getLocalProfile: (id) => httpRequest(ROUTES.getLocalProfile, { id }),
  listItineraries: (query) => httpRequest(ROUTES.listItineraries, {
    query: { ...pageParams(query), city: query.city, localId: query.localId },
  }),
  createItinerary: (body) => httpRequest(ROUTES.createItinerary, { body, retryNetwork: true }),
  updateItinerary: (id, body) => httpRequest(ROUTES.updateItinerary, { id, body, retryNetwork: true }),
  deleteItinerary: (id) => httpRequest(ROUTES.deleteItinerary, { id, retryNetwork: true }),
  listNotifications: ({ cursor, limit } = {}) => httpRequest(ROUTES.listNotifications, {
    query: { cursor, limit: limit === undefined ? undefined : String(limit) },
  }),
  markNotificationsRead: (ids) => httpRequest(ROUTES.markNotificationsRead, { body: { ids } }),
  updateSettings: (body) => httpRequest(ROUTES.updateSettings, { body, retryNetwork: true }),
  uploadAvatar(file) {
    const body = new FormData();
    body.set("file", file);
    return httpRequest(ROUTES.uploadAvatar, { body });
  },
  removeAvatar: () => httpRequest(ROUTES.removeAvatar),
  report: (body) => httpRequest(ROUTES.report, { body, retryNetwork: true }),
  listBlocked: () => httpRequest(ROUTES.listBlocked),
  pageBlocked: (query) => httpRequest(ROUTES.listBlocked, { query: pageParams(query) }),
  blockUser: (userId) => httpRequest(ROUTES.blockUser, { body: { userId } }),
  unblockUser: (id) => httpRequest(ROUTES.unblockUser, { id }),
  subscribe(channel, cb) {
    realtime ??= createRealtimeClient({
      fetchToken: () => httpRequest<RealtimeTokenResponse>(ROUTES.realtimeToken),
    });
    return realtime.subscribe(channel, cb);
  },
};
