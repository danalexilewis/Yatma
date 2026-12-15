import type {
	ClosedPrioritisationSession,
	PrioritisationSession,
	Task,
	TaskId
} from '@yatma/core';
import {
	cardProgressOf,
	eisenhowerBucket,
	formatClosedSummary,
	importanceBucket,
	methodDef,
	nextCardPair,
	sortTasksByPosition
} from '@yatma/core';
import { useState } from 'react';
import {
	Pressable,
	StyleSheet,
	Text,
	useWindowDimensions,
	View
} from 'react-native';

import {
	applyCardPick,
	approveAndStartPrioritisation,
	closePrioritisation
} from '../../application/prioritisationSession';
import { useAppStore } from '../../state/atoms';
import { quadrantColor, useTheme } from '../../theme/theme';
import { TaskCover } from '../task/TaskCover';
import {
	compactCardMinHeight,
	prioritisationFillsPane
} from './prioritisationLayout';
import { radius, stroke } from "../../ui/geometry";

/** In-thread judgement card. Open sessions write immediately; closed sessions preserve a visual snapshot. */
export function PrioritisationCard(props: {
	readonly session: PrioritisationSession;
	readonly messageId: string;
	readonly busy?: boolean;
	readonly paneHeight?: number;
}) {
	const theme = useTheme();
	const store = useAppStore();
	const { width } = useWindowDimensions();
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const disabled = Boolean(props.busy) || saving;
	const fill = prioritisationFillsPane(width);
	const compactMinHeight = fill
		? compactCardMinHeight(props.paneHeight ?? 0)
		: undefined;

	async function run(work: () => Promise<unknown>) {
		if (disabled) return;
		setSaving(true);
		setError(null);
		try {
			await work();
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : 'Could not save. Try again.'
			);
		} finally {
			setSaving(false);
		}
	}

	const session = props.session;
	if (session.status === 'closed') {
		return <ClosedReceipt session={session} />;
	}

	if (session.status === 'needs_approval') {
		const method = methodDef(session.method);
		return (
			<View
				style={[
					styles.card,
					{
						borderColor: theme.colors.line,
						backgroundColor: theme.colors.surface,
						gap: 12
					}
				]}
			>
				<Text
					style={{
						color: theme.colors.ink,
						fontSize: theme.type.row,
						fontWeight: '600'
					}}
				>
					{method.title} is not approved.
				</Text>
				<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
					Approve it to open this method in the thread.
				</Text>
				<Pressable
					accessibilityRole='button'
					accessibilityLabel={`Approve ${method.title} and start`}
					disabled={disabled}
					onPress={() =>
						void run(() =>
							approveAndStartPrioritisation(store, {
								method: session.method,
								messageId: props.messageId
							})
						)
					}
					style={[
						styles.action,
						{ backgroundColor: theme.colors.pine, opacity: disabled ? 0.5 : 1 }
					]}
				>
					<Text style={{ color: theme.colors.onPine, fontWeight: '600' }}>
						Approve and start
					</Text>
				</Pressable>
				{error ? (
					<Text
						accessibilityRole='alert'
						style={{ color: theme.colors.danger }}
					>
						{error}
					</Text>
				) : null}
			</View>
		);
	}

	const method = methodDef(session.method);
	const sessionIds = new Set(session.tasks.map((entry) => entry.id));
	const live = sortTasksByPosition([
		...store.state.folded.tasks.values()
	]).filter((task) => sessionIds.has(task.id) && !task.deletedAt);
	const intro = session.perspective?.trim() || method.intro;

	return (
		<View
			style={[
				styles.card,
				{
					borderColor: theme.colors.line,
					backgroundColor: theme.colors.surface,
					...(compactMinHeight ? { minHeight: compactMinHeight } : null)
				}
			]}
		>
			<Text
				style={{
					color: theme.colors.ink,
					fontSize: theme.type.row,
					fontWeight: '700'
				}}
			>
				{method.title}
			</Text>
			<Text
				style={{
					color: theme.colors.muted,
					fontSize: theme.type.meta,
					marginBottom: 8
				}}
			>
				{intro}
			</Text>
			<View style={fill ? styles.boardFill : styles.board}>
				{session.method === 'eisenhower' ? (
					<EisenhowerBoard
						tasks={live}
						fill={fill}
						disabled={disabled}
						onPlace={(taskId, quadrant) =>
							void run(() => store.updateTask({ taskId, quadrant }))
						}
					/>
				) : null}
				{session.method === 'importance' ? (
					<ImportanceBoard
						tasks={live}
						fill={fill}
						disabled={disabled}
						onPlace={(taskId, priority) =>
							void run(() => store.updateTask({ taskId, priority }))
						}
					/>
				) : null}
				{session.method === 'rank' ? (
					<RankBoard
						tasks={live}
						disabled={disabled}
						onMove={(taskId, beforeId) =>
							void run(() =>
								store.updateTask({
									taskId,
									placement: beforeId
										? { kind: 'before', taskId: beforeId }
										: { kind: 'bottom' }
								})
							)
						}
					/>
				) : null}
				{session.method === 'cards' ? (
					<CardPickBoard
						session={session}
						tasks={live}
						fill={fill}
						disabled={disabled}
						onPick={(winner, strength) =>
							void run(() =>
								applyCardPick(store, {
									messageId: props.messageId,
									winner,
									strength
								})
							)
						}
					/>
				) : null}
			</View>
			<Pressable
				accessibilityRole='button'
				accessibilityLabel='Done'
				disabled={disabled}
				onPress={() =>
					void run(() => closePrioritisation(store, props.messageId))
				}
				style={[
					styles.action,
					{ borderColor: theme.colors.line, opacity: disabled ? 0.5 : 1 }
				]}
			>
				<Text style={{ color: theme.colors.pine, fontWeight: '600' }}>
					Done
				</Text>
			</Pressable>
			{error ? (
				<Text
					accessibilityRole='alert'
					style={{ color: theme.colors.danger, marginTop: 8 }}
				>
					{error}
				</Text>
			) : null}
		</View>
	);
}

function Hint(props: { readonly children: string }) {
	const theme = useTheme();
	return (
		<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
			{props.children}
		</Text>
	);
}

function ClosedReceipt(props: { readonly session: ClosedPrioritisationSession }) {
	const theme = useTheme();
	const method = methodDef(props.session.method);
	const items = props.session.items ?? [];
	const summary = formatClosedSummary(props.session).replace(`${method.title} · `, '');
	return (
		<View
			style={[
				styles.card,
				{
					borderColor: theme.colors.line,
					backgroundColor: theme.colors.surface,
					gap: 10
				}
			]}
		>
			<Text
				style={{
					color: theme.colors.ink,
					fontSize: theme.type.row,
					fontWeight: '700'
				}}
			>
				{method.title}
			</Text>
			<Hint>{summary}</Hint>
			{method.buckets ? (
				<ClosedBuckets session={props.session} items={items} />
			) : (
				<ClosedRank items={items} />
			)}
		</View>
	);
}

function ClosedBuckets(props: {
	readonly session: ClosedPrioritisationSession;
	readonly items: NonNullable<ClosedPrioritisationSession['items']>;
}) {
	const method = methodDef(props.session.method);
	const buckets = method.buckets ?? [];
	const lanes = buckets;
	const isMatrix = props.session.method === 'eisenhower';
	const unsorted = isMatrix
		? props.items.filter((item) => item.value == null)
		: [];
	return (
		<View style={isMatrix ? styles.matrix : styles.stack}>
			{unsorted.length > 0 ? (
				<ClosedLane title='Unsorted' items={unsorted} />
			) : null}
			{isMatrix ? (
				[0, 2].map((start) => (
					<View key={start} style={styles.matrixRow}>
						{lanes.slice(start, start + 2).map((bucket) => (
								<ClosedLane
									key={bucket.id}
									title={bucket.label}
									accent={bucket.id}
									items={props.items.filter((item) => item.value === bucket.id)}
								/>
							))}
					</View>
				))
			) : (
				lanes.map((bucket) => (
					<ClosedLane
						key={bucket.id}
						title={bucket.label}
						items={props.items.filter(
							(item) => (item.value ?? 'none') === bucket.id
						)}
					/>
				))
			)}
		</View>
	);
}

function ClosedRank(props: {
	readonly items: NonNullable<ClosedPrioritisationSession['items']>;
}) {
	const shown = props.items.slice(0, 8);
	const extra = props.items.length - shown.length;
	return (
		<View style={styles.chipStack}>
			{shown.map((item, index) => (
				<ClosedChip key={item.id} item={item} index={index + 1} />
			))}
			{extra > 0 ? <Hint>{`+${extra} more`}</Hint> : null}
		</View>
	);
}

function ClosedLane(props: {
	readonly title: string;
	readonly items: NonNullable<ClosedPrioritisationSession['items']>;
	readonly accent?: string;
}) {
	const theme = useTheme();
	const accent =
		props.accent === 'do' ||
		props.accent === 'schedule' ||
		props.accent === 'delegate' ||
		props.accent === 'eliminate'
			? quadrantColor(theme, props.accent)
			: theme.colors.line;
	const shown = props.items.slice(0, 3);
	const extra = props.items.length - shown.length;
	return (
		<View
			style={[
				styles.lane,
				styles.matrixCell,
				{ borderColor: accent, backgroundColor: theme.colors.wash }
			]}
		>
			<Text
				style={{
					color: theme.colors.ink,
					fontWeight: '700',
					fontSize: 13,
					marginBottom: 6
				}}
			>
				{props.title}
			</Text>
			{shown.length === 0 ? (
				<Hint>Empty</Hint>
			) : (
				<View style={styles.chipWrap}>
					{shown.map((item) => (
						<ClosedChip key={item.id} item={item} />
					))}
					{extra > 0 ? <Hint>{`+${extra}`}</Hint> : null}
				</View>
			)}
		</View>
	);
}

function ClosedChip(props: {
	readonly item: NonNullable<ClosedPrioritisationSession['items']>[number];
	readonly index?: number;
}) {
	const theme = useTheme();
	return (
		<View
			style={[
				styles.chip,
				{ borderColor: theme.colors.line, backgroundColor: theme.colors.surface }
			]}
		>
			<TaskCover
				task={{
					id: props.item.id,
					title: props.item.title,
					notes: props.item.notes,
					imageUrl: props.item.imageUrl
				}}
				project={{ imageUrl: props.item.projectImageUrl }}
				size={24}
			/>
			<Text
				numberOfLines={2}
				style={{ color: theme.colors.ink, fontWeight: '600', flex: 1, fontSize: 13 }}
			>
				{props.index ? `${props.index}. ` : ''}
				{props.item.title}
			</Text>
		</View>
	);
}

function EisenhowerBoard(props: {
	readonly tasks: readonly Task[];
	readonly fill: boolean;
	readonly disabled: boolean;
	readonly onPlace: (taskId: TaskId, quadrant: Task['quadrant']) => void;
}) {
	const [selectedId, setSelectedId] = useState<TaskId | null>(null);
	const method = methodDef('eisenhower');
	const unsorted = props.tasks.filter(
		(task) => eisenhowerBucket(task.quadrant) === 'unsorted'
	);
	return (
		<View style={props.fill ? styles.stackFill : styles.stack}>
			{unsorted.length > 0 ? (
				<Lane
					title='Unsorted'
					tasks={unsorted}
					selectedId={selectedId}
					disabled={props.disabled}
					wrap
					onSelect={setSelectedId}
				/>
			) : null}
			<View style={props.fill ? styles.matrixFill : styles.matrix}>
				{[0, 2].map((start) => (
					<View
						key={start}
						style={props.fill ? styles.matrixRowFill : styles.matrixRow}
					>
						{(method.buckets ?? []).slice(start, start + 2).map((bucket) => (
							<View key={bucket.id} style={styles.matrixCell}>
								<Lane
									title={bucket.label}
									accent={bucket.id}
									tasks={props.tasks.filter(
										(task) => task.quadrant === bucket.id
									)}
									selectedId={selectedId}
									disabled={props.disabled}
									fill={props.fill}
									wrap
									onSelect={setSelectedId}
									onPlace={
										selectedId
											? () => {
													props.onPlace(
														selectedId,
														bucket.id as Task['quadrant']
													);
													setSelectedId(null);
												}
											: undefined
									}
								/>
							</View>
						))}
					</View>
				))}
			</View>
			<Hint>
				{selectedId
					? 'Tap Place on a quadrant.'
					: 'Tap a task, then Place on a quadrant.'}
			</Hint>
		</View>
	);
}

function ImportanceBoard(props: {
	readonly tasks: readonly Task[];
	readonly fill: boolean;
	readonly disabled: boolean;
	readonly onPlace: (taskId: TaskId, priority: Task['priority']) => void;
}) {
	const [selectedId, setSelectedId] = useState<TaskId | null>(null);
	const method = methodDef('importance');
	return (
		<View style={props.fill ? styles.stackFill : styles.stack}>
			{(method.buckets ?? []).map((bucket) => (
				<Lane
					key={bucket.id}
					title={bucket.label}
					tasks={props.tasks.filter(
						(task) => importanceBucket(task.priority) === bucket.id
					)}
					selectedId={selectedId}
					disabled={props.disabled}
					fill={props.fill}
					wrap
					onSelect={setSelectedId}
					onPlace={
						selectedId
							? () => {
									props.onPlace(
										selectedId,
										bucket.id === 'none'
											? null
											: (bucket.id as Task['priority'])
									);
									setSelectedId(null);
								}
							: undefined
					}
				/>
			))}
			<Hint>Tap a task, then a lane.</Hint>
		</View>
	);
}

function RankBoard(props: {
	readonly tasks: readonly Task[];
	readonly disabled: boolean;
	readonly onMove: (taskId: TaskId, beforeId: TaskId | null) => void;
}) {
	const theme = useTheme();
	const [selectedId, setSelectedId] = useState<TaskId | null>(null);
	return (
		<View style={{ gap: 6 }}>
			{props.tasks.map((task, index) => (
				<Pressable
					key={task.id}
					accessibilityRole='button'
					accessibilityLabel={
						selectedId && selectedId !== task.id
							? `Place before ${task.title}`
							: task.title
					}
					disabled={props.disabled}
					onPress={() => {
						if (selectedId && selectedId !== task.id) {
							props.onMove(selectedId, task.id);
							setSelectedId(null);
							return;
						}
						setSelectedId(task.id);
					}}
				>
					<TaskChip
						task={task}
						selected={selectedId === task.id}
						index={index + 1}
					/>
				</Pressable>
			))}
			{selectedId ? (
				<Pressable
					accessibilityRole='button'
					accessibilityLabel='Move to end'
					disabled={props.disabled}
					onPress={() => {
						props.onMove(selectedId, null);
						setSelectedId(null);
					}}
				>
					<Text style={{ color: theme.colors.pine, fontWeight: '600' }}>
						Move to end
					</Text>
				</Pressable>
			) : (
				<Hint>Tap a task, then where it should sit.</Hint>
			)}
		</View>
	);
}

function CardPickBoard(props: {
	readonly session: Extract<PrioritisationSession, { status: 'open' }>;
	readonly tasks: readonly Task[];
	readonly fill: boolean;
	readonly disabled: boolean;
	readonly onPick: (winner: TaskId, strength: 1 | 2) => void;
}) {
	const progress = cardProgressOf(props.session);
	const pair = nextCardPair(progress);
	const byId = new Map(props.tasks.map((task) => [task.id, task]));
	if (progress.pending.length === 0) {
		return (
			<Hint>
				{`Ranking complete. ${progress.ranked.length} ${
					progress.ranked.length === 1 ? 'task' : 'tasks'
				} ordered.`}
			</Hint>
		);
	}
	if (!pair) {
		return <Hint>Working out the next pair…</Hint>;
	}
	const left = byId.get(pair.candidate);
	const right = byId.get(pair.pivot);
	if (!left || !right) return <Hint>A compared task is no longer available.</Hint>;
	return (
		<View style={props.fill ? styles.stackFill : styles.stack}>
			<Hint>
				{`${progress.pending.length} left. Tap which matters more. x2 jumps further.`}
			</Hint>
			<View style={props.fill ? styles.pairFill : styles.pair}>
				<CompareCard
					task={left}
					fill={props.fill}
					disabled={props.disabled}
					onPick={(strength) => props.onPick(left.id, strength)}
				/>
				<CompareCard
					task={right}
					fill={props.fill}
					disabled={props.disabled}
					onPick={(strength) => props.onPick(right.id, strength)}
				/>
			</View>
		</View>
	);
}

function CompareCard(props: {
	readonly task: Task;
	readonly fill: boolean;
	readonly disabled: boolean;
	readonly onPick: (strength: 1 | 2) => void;
}) {
	const theme = useTheme();
	const store = useAppStore();
	const project = props.task.projectId
		? store.state.folded.projects.get(props.task.projectId)
		: undefined;
	return (
		<View
			style={[
				styles.compare,
				props.fill ? styles.compareFill : null,
				{
					borderColor: theme.colors.line,
					backgroundColor: theme.colors.wash,
					flex: 1
				}
			]}
		>
			<Pressable
				accessibilityRole='button'
				accessibilityLabel={`More important: ${props.task.title}`}
				disabled={props.disabled}
				onPress={() => props.onPick(1)}
				style={props.fill ? styles.pickFill : styles.pick}
			>
				<View style={{ gap: 10 }}>
					<TaskCover
						task={props.task}
						project={project}
						size={props.fill ? 72 : 48}
					/>
					<Text
						style={{
							color: theme.colors.ink,
							fontWeight: '700',
							fontSize: theme.type.row
						}}
					>
						{props.task.title}
					</Text>
				</View>
			</Pressable>
			<Pressable
				accessibilityRole='button'
				accessibilityLabel={`Much more important: ${props.task.title}`}
				disabled={props.disabled}
				onPress={() => props.onPick(2)}
				style={[styles.x2, { borderColor: theme.colors.pine }]}
			>
				<Text style={{ color: theme.colors.pine, fontWeight: '700' }}>x2</Text>
			</Pressable>
		</View>
	);
}

function Lane(props: {
	readonly title: string;
	readonly tasks: readonly Task[];
	readonly selectedId: TaskId | null;
	readonly disabled: boolean;
	readonly onSelect: (taskId: TaskId) => void;
	readonly onPlace?: () => void;
	readonly accent?: string;
	readonly fill?: boolean;
	readonly wrap?: boolean;
}) {
	const theme = useTheme();
	const accent =
		props.accent === 'do' ||
		props.accent === 'schedule' ||
		props.accent === 'delegate' ||
		props.accent === 'eliminate'
			? quadrantColor(theme, props.accent)
			: theme.colors.line;
	return (
		<View
			style={[
				styles.lane,
				props.fill ? styles.laneFill : null,
				{ borderColor: accent, backgroundColor: theme.colors.wash }
			]}
		>
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 8,
					marginBottom: 6
				}}
			>
				<Text
					style={{
						color: theme.colors.ink,
						fontWeight: '700',
						fontSize: 13,
						flex: 1
					}}
				>
					{props.title}
				</Text>
				{props.onPlace ? (
					<Pressable
						accessibilityRole='button'
						accessibilityLabel={`Place in ${props.title}`}
						disabled={props.disabled}
						onPress={props.onPlace}
						hitSlop={8}
					>
						<Text
							style={{
								color: theme.colors.pine,
								fontWeight: '700',
								fontSize: 13
							}}
						>
							Place
						</Text>
					</Pressable>
				) : null}
			</View>
			{props.tasks.length === 0 ? (
				<Text style={{ color: theme.colors.muted, fontSize: 12 }}>Empty</Text>
			) : (
				<View style={props.wrap ? styles.chipWrap : styles.chipStack}>
					{props.tasks.map((task) => (
						<Pressable
							key={task.id}
							accessibilityRole='button'
							accessibilityLabel={task.title}
							disabled={props.disabled}
							onPress={() => props.onSelect(task.id)}
							style={styles.chipHit}
						>
							<TaskChip task={task} selected={props.selectedId === task.id} />
						</Pressable>
					))}
				</View>
			)}
		</View>
	);
}

function TaskChip(props: {
	readonly task: Task;
	readonly selected: boolean;
	readonly index?: number;
}) {
	const theme = useTheme();
	const store = useAppStore();
	const project = props.task.projectId
		? store.state.folded.projects.get(props.task.projectId)
		: undefined;
	return (
		<View
			style={[
				styles.chip,
				{
					borderColor: props.selected ? theme.colors.pine : theme.colors.line,
					backgroundColor: props.selected
						? theme.colors.pineSoft
						: theme.colors.surface
				}
			]}
		>
			<TaskCover task={props.task} project={project} size={28} />
			<Text style={{ color: theme.colors.ink, fontWeight: '600', flex: 1 }}>
				{props.index ? `${props.index}. ` : ''}
				{props.task.title}
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		borderWidth: stroke.outline,
		borderRadius: radius.card,
		padding: 12,
		gap: 4,
		flexDirection: 'column'
	},
	board: {
		gap: 8
	},
	boardFill: {
		flexGrow: 1,
		flex: 1,
		gap: 8
	},
	stack: {
		gap: 10
	},
	stackFill: {
		flex: 1,
		gap: 10
	},
	matrix: {
		gap: 8
	},
	matrixFill: {
		flex: 1,
		gap: 8
	},
	matrixRow: {
		flexDirection: 'row',
		gap: 8
	},
	matrixRowFill: {
		flexDirection: 'row',
		gap: 8,
		flex: 1
	},
	matrixCell: {
		flex: 1,
		minWidth: 0
	},
	pair: {
		flexDirection: 'row',
		gap: 8
	},
	pairFill: {
		flexDirection: 'row',
		gap: 8,
		flex: 1
	},
	action: {
		minHeight: 44,
		borderRadius: radius.control,
		alignItems: 'center',
		justifyContent: 'center',
		borderWidth: stroke.outline,
		marginTop: 8
	},
	lane: {
		borderWidth: stroke.outline,
		borderRadius: radius.card,
		padding: 8,
		gap: 6
	},
	laneFill: {
		flex: 1,
		minHeight: 88
	},
	chipWrap: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 6
	},
	chipStack: {
		gap: 6
	},
	chipHit: {
		maxWidth: '100%'
	},
	chip: {
		borderWidth: stroke.outline,
		borderRadius: radius.control,
		paddingHorizontal: 10,
		paddingVertical: 8,
		minHeight: 40,
		maxWidth: '100%',
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		justifyContent: 'flex-start'
	},
	compare: {
		borderWidth: stroke.outline,
		borderRadius: radius.card,
		padding: 10,
		gap: 8
	},
	compareFill: {
		minHeight: 0
	},
	pick: {
		minHeight: 88,
		justifyContent: 'center'
	},
	pickFill: {
		flex: 1,
		minHeight: 88,
		justifyContent: 'center'
	},
	x2: {
		minHeight: 36,
		borderRadius: radius.control,
		borderWidth: stroke.outline,
		alignItems: 'center',
		justifyContent: 'center'
	}
});
