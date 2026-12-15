import type { DayEntry } from "@yatma/core";
import { useImperativeHandle, useRef } from "react";
import type { FlatList } from "react-native-gesture-handler";
import DraggableFlatList from "react-native-draggable-flatlist";

import type { TodayListProps } from "./TodayList.types";

/** Native touch dragging retains the list's animation and edge autoscroll. */
export function TodayList({ listRef, onOffsetChange, disabled, ...props }: TodayListProps) {
  const list = useRef<FlatList<DayEntry>>(null);
  useImperativeHandle(listRef, () => ({
    scrollToOffset: (options) => list.current?.scrollToOffset(options),
  }));
  return (
    <DraggableFlatList
      ref={list}
      onScrollOffsetChange={onOffsetChange}
      {...props}
      activationDistance={8}
      containerStyle={{ flex: 1 }}
      scrollEnabled={!disabled && props.scrollEnabled !== false}
    />
  );
}
