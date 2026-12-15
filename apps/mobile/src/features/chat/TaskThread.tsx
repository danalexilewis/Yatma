import { threadMessageKey } from '@yatma/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
	FlatList,
	Platform,
	Pressable,
	StyleSheet,
	Text,
	View
} from 'react-native';

import { presentTaskLists, type PresentedTimelineRow } from './backlogList';
import { DeliverableCard } from './DeliverableCard';
import { PrioritisationCard } from './PrioritisationCard';
import { MessageLines, MessagePartView } from './RefUnfurl';
import { TaskListSummary } from './TaskListSummary';
import { planThreadScroll, readThreadViewport } from './threadScroll';
import { useThreadTimeline, type ActiveThreadTurn } from './useThreadTimeline';
import { useAppStore } from '../../state/atoms';
import { useTheme } from '../../theme/theme';
import { radius, stroke } from "../../ui/geometry";

/** One bounded virtual list. The latest page is pinned to the bottom; scrolling up loads history. */
export function TaskThread(props: {
	readonly activeTurn?: ActiveThreadTurn;
	readonly busy?: boolean;
	readonly followRequest: number;
	readonly focusMessage?: {
		readonly chatId: string;
		readonly messageId: string;
		readonly request: number;
	} | null;
	readonly footer?: ReactNode;
	readonly onSelectFollowup?: (question: string) => void;
}) {
	const theme = useTheme();
	const store = useAppStore();
	const timeline = useThreadTimeline(store.state.folded, props.activeTurn);
	const [expandedLists, setExpandedLists] = useState<ReadonlySet<string>>(
		() => new Set()
	);
	const rows = presentTaskLists(timeline.rows, {
		latestKey: timeline.latestTaskListKey,
		expandedKeys: expandedLists
	});
	const scroll = useRef<FlatList<PresentedTimelineRow>>(null);
	const timelineRef = useRef(timeline);
	timelineRef.current = timeline;
	const viewportHeight = useRef(0);
	const [paneHeight, setPaneHeight] = useState(0);
	const previousHeight = useRef(0);
	const previousFirstKey = useRef<string | undefined>(undefined);
	const scrollOffset = useRef(0);
	const positioned = useRef(false);
	const seenBottom = useRef(false);
	const programmatic = useRef(false);
	const pendingFocus = useRef<string | null>(null);
	const pendingFocusId = useRef<string | null>(null);
	const seenFocus = useRef(0);
	const autoFills = useRef(0);
	const holdFollow = useRef(false);
	const [focusedKey, setFocusedKey] = useState<string | null>(null);

	function scrollToMeasuredEnd(animated: boolean) {
		const overflow = Math.max(
			0,
			previousHeight.current - viewportHeight.current
		);
		programmatic.current = true;
		if (viewportHeight.current > 0 && previousHeight.current > 0)
			scroll.current?.scrollToOffset({ offset: overflow, animated });
		else scroll.current?.scrollToEnd({ animated });
		requestAnimationFrame(() => {
			if (timelineRef.current.isFollowing() && !pendingFocus.current) {
				const again = Math.max(
					0,
					previousHeight.current - viewportHeight.current
				);
				scroll.current?.scrollToOffset({ offset: again, animated: false });
			}
			requestAnimationFrame(() => {
				programmatic.current = false;
				seenBottom.current = true;
			});
		});
	}
	function applyContentSize(height: number) {
		const firstKey = timelineRef.current.rows[0]?.key;
		const hold = holdFollow.current;
		holdFollow.current = false;
		const plan = planThreadScroll({
			following: timelineRef.current.isFollowing() && !hold,
			pendingFocus: pendingFocus.current !== null,
			hasOlder: timelineRef.current.hasOlder,
			grewUp:
				previousFirstKey.current !== undefined &&
				firstKey !== previousFirstKey.current,
			viewport: viewportHeight.current,
			height,
			previousHeight: previousHeight.current,
			offset: scrollOffset.current
		});
		previousFirstKey.current = firstKey;
		previousHeight.current = height;
		if (plan.type === 'end') {
			scrollToMeasuredEnd(false);
			if (viewportHeight.current > 0 && height > 0) positioned.current = true;
			if (plan.fillOlder && autoFills.current < 2) {
				autoFills.current += 1;
				timelineRef.current.pageOlder();
			}
			return;
		}
		if (plan.type === 'pin') {
			scrollOffset.current = plan.offset;
			programmatic.current = true;
			scroll.current?.scrollToOffset({ offset: plan.offset, animated: false });
			requestAnimationFrame(() => {
				programmatic.current = false;
			});
		}
	}
	useEffect(() => {
		setExpandedLists(new Set());
	}, [store.state.accountId]);
	useEffect(() => {
		const focus = props.focusMessage;
		if (!focus || focus.request === seenFocus.current) return;
		seenFocus.current = focus.request;
		const key = timelineRef.current.reveal(focus);
		if (!key) return;
		pendingFocus.current = key;
		pendingFocusId.current = threadRowId(focus.chatId, focus.messageId);
		setFocusedKey(key);
	}, [props.focusMessage]);
	useEffect(() => {
		const key = pendingFocus.current;
		if (!key) return;
		const index = rows.findIndex(
			(row) => row.kind === 'heading' && threadMessageKey(row.entry) === key
		);
		if (index < 0) return;
		pendingFocus.current = null;
		positioned.current = true;
		seenBottom.current = true;
		programmatic.current = true;
		const focusId = pendingFocusId.current;
		requestAnimationFrame(() => {
			if (!revealThreadRow(focusId))
				scroll.current?.scrollToIndex({
					index,
					viewPosition: 0.15,
					animated: false
				});
			requestAnimationFrame(() => {
				revealThreadRow(focusId);
				programmatic.current = false;
			});
		});
	}, [rows, focusedKey]);
	useEffect(() => {
		if (!props.followRequest) return;
		setFocusedKey(null);
		pendingFocus.current = null;
		timelineRef.current.jumpToLatest();
		scrollToMeasuredEnd(true);
	}, [props.followRequest]);
	function jumpToLatest() {
		setFocusedKey(null);
		pendingFocus.current = null;
		timeline.jumpToLatest();
		scrollToMeasuredEnd(true);
	}
	function toggleTaskList(key: string) {
		holdFollow.current = true;
		setExpandedLists((current) => {
			const next = new Set(current);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	}
	function renderRow({
		item,
		index
	}: {
		item: PresentedTimelineRow;
		index: number;
	}) {
		const user = item.entry.message.role === 'user';
		const focused =
			focusedKey !== null && threadMessageKey(item.entry) === focusedKey;
		const first = !sameMessage(rows[index - 1], item);
		const last = !sameMessage(item, rows[index + 1]);
		return (
			<View
				nativeID={
					item.kind === 'heading'
						? threadRowId(item.entry.chatId, item.entry.message.id)
						: undefined
				}
				style={[styles.column, { paddingHorizontal: theme.space.screenX }]}
			>
				<View
					style={[
						styles.message,
						{
							marginTop: first && index > 0 ? 14 : 0,
							paddingTop: first ? 4 : 0,
							paddingBottom: last ? 8 : 2,
							borderTopLeftRadius: first ? radius.card : 0,
							borderTopRightRadius: first ? radius.card : 0,
							borderBottomLeftRadius: last ? radius.card : 0,
							borderBottomRightRadius: last ? radius.card : 0,
							backgroundColor: focused
								? theme.colors.pineSoft
								: user
									? theme.colors.wash
									: 'transparent',
							marginLeft: user ? 36 : 0
						}
					]}
				>
					{item.kind === 'heading' ? (
						<Text
							style={{
								color: theme.colors.muted,
								fontSize: 12,
								paddingTop: 2,
								paddingBottom: 4
							}}
						>
							{user
								? 'You'
								: item.entry.message.role === 'assistant'
									? 'Yatma'
									: 'Note'}
							{' · '}
							{new Date(item.entry.message.at).toLocaleString([], {
								day: 'numeric',
								month: 'short',
								hour: 'numeric',
								minute: '2-digit'
							})}
						</Text>
					) : item.kind === 'followups' ? (
						<View style={{ gap: 8, paddingTop: 6, paddingBottom: 8 }}>
							{item.questions.map((question, questionIndex) => (
								<Pressable
									key={`${questionIndex}:${question}`}
									accessibilityRole='button'
									accessibilityLabel={question}
									disabled={props.busy || !props.onSelectFollowup}
									onPress={() => props.onSelectFollowup?.(question)}
									style={{
										minHeight: 44,
										justifyContent: 'center',
										borderWidth: stroke.outline,
										borderColor: theme.colors.line,
										borderRadius: radius.card,
										paddingHorizontal: 12,
										paddingVertical: 10,
										backgroundColor: 'transparent',
										opacity: props.busy ? 0.5 : 1
									}}
								>
									<Text
										style={{
											color: theme.colors.pine,
											fontSize: theme.type.row,
											lineHeight: 22
										}}
									>
										{question}
									</Text>
								</Pressable>
							))}
						</View>
					) : item.kind === 'lines' ? (
						<MessageLines parts={item.parts} />
					) : item.kind === 'taskListSummary' ? (
						<TaskListSummary
							row={item}
							onToggle={() => toggleTaskList(threadMessageKey(item.entry))}
						/>
					) : item.kind === 'deliverable' ? (
						<DeliverableCard deliverable={item.deliverable} />
					) : item.kind === 'prioritise' ? (
						<PrioritisationCard
							session={item.session}
							messageId={item.entry.message.id}
							busy={props.busy}
							paneHeight={paneHeight}
						/>
					) : (
						<MessagePartView part={item.part} />
					)}
				</View>
			</View>
		);
	}
	return (
		<View style={styles.frame}>
			<FlatList
				ref={scroll}
				style={styles.frame}
				data={rows}
				extraData={{ focusedKey, busy: props.busy, expandedLists, paneHeight }}
				keyExtractor={(row) => row.key}
				renderItem={renderRow}
				accessibilityLabel='Conversation'
				keyboardShouldPersistTaps='handled'
				contentContainerStyle={styles.content}
				initialNumToRender={Math.max(24, rows.length)}
				maxToRenderPerBatch={24}
				windowSize={9}
				onLayout={(event) => {
					const height = event.nativeEvent.layout.height;
					viewportHeight.current = height;
					setPaneHeight(height);
					if (previousHeight.current > 0)
						applyContentSize(previousHeight.current);
				}}
				onScroll={(event) => {
					const { contentOffset, contentSize, layoutMeasurement } =
						event.nativeEvent;
					const reading = readThreadViewport({
						offset: contentOffset.y,
						viewport: layoutMeasurement.height,
						contentHeight: contentSize.height
					});
					scrollOffset.current = contentOffset.y;
					if (reading.atBottom) seenBottom.current = true;
					if (programmatic.current) return;
					if (positioned.current)
						timelineRef.current.reportViewport(reading.atBottom);
					if (positioned.current && seenBottom.current && reading.nearTop)
						timelineRef.current.pageOlder();
				}}
				scrollEventThrottle={32}
				onContentSizeChange={(_width, height) => applyContentSize(height)}
				onScrollToIndexFailed={(info) => {
					const offset = Math.max(0, info.averageItemLength * info.index - 40);
					scroll.current?.scrollToOffset({ offset, animated: false });
					setTimeout(() => {
						if (revealThreadRow(pendingFocusId.current)) return;
						scroll.current?.scrollToIndex({
							index: info.index,
							viewPosition: 0.15,
							animated: false
						});
					}, 60);
				}}
				ListEmptyComponent={
					<View style={[styles.column, { padding: theme.space.screenX }]}>
						<Text style={{ color: theme.colors.muted, lineHeight: 24 }}>
							Ask a question, plan what belongs in Today, or type /list to see
							your open backlog. /search looks through past conversations and
							tasks. Use @task and @project to bring specific context into the
							conversation.
						</Text>
					</View>
				}
				ListFooterComponent={
					<View
						style={[styles.column, { paddingHorizontal: theme.space.screenX }]}
					>
						{props.busy && !props.activeTurn?.text ? (
							<Text style={{ color: theme.colors.muted, paddingVertical: 12 }}>
								Yatma is thinking…
							</Text>
						) : null}
						{props.footer}
					</View>
				}
			/>
			{!timeline.followingLatest ? (
				<ThreadAction
					label={props.busy ? 'New reply · Jump to latest' : 'Jump to latest'}
					onPress={jumpToLatest}
				/>
			) : null}
		</View>
	);
}

function sameMessage(
	left?: PresentedTimelineRow,
	right?: PresentedTimelineRow
) {
	if (!left || !right) return false;
	return threadMessageKey(left.entry) === threadMessageKey(right.entry);
}

function threadRowId(chatId: string, messageId: string) {
	return `thread-${chatId}-${messageId}`;
}

/** Brings a loaded message row into view. Web can see the row once FlatList has mounted it. */
function revealThreadRow(id: string | null) {
	if (!id || Platform.OS !== 'web' || typeof document === 'undefined')
		return false;
	const node = document.getElementById(id);
	node?.scrollIntoView({ block: 'center' });
	return node !== null;
}

function ThreadAction(props: {
	readonly label: string;
	readonly onPress: () => void;
}) {
	const theme = useTheme();
	return (
		<Pressable
			accessibilityRole='button'
			onPress={props.onPress}
			style={styles.action}
		>
			<Text style={{ color: theme.colors.pine, fontWeight: '600' }}>
				{props.label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	frame: { flex: 1, width: '100%', minWidth: 0 },
	content: {
		flexGrow: 1,
		justifyContent: 'flex-end',
		paddingTop: 8,
		paddingBottom: 24
	},
	column: { width: '100%', maxWidth: 760, alignSelf: 'center', minWidth: 0 },
	message: {
		width: '100%',
		maxWidth: '100%',
		minWidth: 0,
		paddingHorizontal: 12
	},
	action: {
		minHeight: 44,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 16
	}
});
