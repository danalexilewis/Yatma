import {
  assistantMessageId,
  pageThreadMessages,
  reconcileThreadMessages,
  selectThreadMessages,
  THREAD_PAGE_SIZE,
  threadMessageKey,
  type ChatId,
  type FoldedEntities,
} from "@yatma/core";
import { useEffect, useRef, useState } from "react";

import { latestTaskListMessageKey } from "./backlogList";
import { flattenThreadMessages } from "./messageParts";

export type ActiveThreadTurn = {
  readonly chatId: ChatId;
  readonly turnId: string;
  readonly text: string;
  readonly at: string;
};

export type FocusedThreadMessage = {
  readonly chatId: string;
  readonly messageId: string;
};

/** Latest page on open. Scrolling up grows the window to the first message and keeps the tail. */
export function useThreadTimeline(folded: FoldedEntities, active?: ActiveThreadTurn) {
  const [startKey, setStartKey] = useState<string | null>(null);
  const [followingLatest, setFollowingLatest] = useState(true);
  const followingRef = useRef(true);
  const paging = useRef(false);
  const messages = reconcileThreadMessages(
    selectThreadMessages(folded),
    active?.text
      ? {
          chatId: active.chatId,
          message: {
            id: assistantMessageId(active.turnId),
            role: "assistant",
            text: active.text,
            at: active.at,
          },
        }
      : undefined,
  );
  const found = startKey
    ? messages.findIndex((message) => threadMessageKey(message) === startKey)
    : -1;
  const startIndex =
    startKey && found >= 0 ? found : Math.max(0, messages.length - THREAD_PAGE_SIZE);
  const visible = messages.slice(startIndex);

  useEffect(() => {
    paging.current = false;
  }, [startKey]);

  function reportViewport(atBottom: boolean) {
    followingRef.current = atBottom;
    if (atBottom !== followingLatest) setFollowingLatest(atBottom);
  }
  function pageOlder() {
    if (paging.current || startIndex <= 0) return;
    const next = pageThreadMessages(messages, visible, "older");
    const first = next.messages[0];
    if (!first) return;
    const key = threadMessageKey(first);
    if (key === startKey) return;
    paging.current = true;
    setStartKey(key);
  }
  function jumpToLatest() {
    followingRef.current = true;
    paging.current = false;
    setFollowingLatest(true);
    setStartKey(null);
  }
  function reveal(target: FocusedThreadMessage) {
    const key = JSON.stringify([target.chatId, target.messageId]);
    const index = messages.findIndex((message) => threadMessageKey(message) === key);
    if (index < 0) return null;
    followingRef.current = false;
    setFollowingLatest(false);
    if (index < startIndex) {
      const context = Math.max(0, index - 2);
      setStartKey(threadMessageKey(messages[context]!));
    }
    return key;
  }
  function isFollowing() {
    return followingRef.current;
  }

  return {
    messages: visible,
    hasOlder: startIndex > 0,
    rows: flattenThreadMessages(visible),
    latestTaskListKey: latestTaskListMessageKey(messages),
    followingLatest,
    pageOlder,
    reportViewport,
    jumpToLatest,
    reveal,
    isFollowing,
  };
}
