import { classifyRefPlacement, extractRefs, type EntityRef } from '@yatma/core';
import { Link } from 'expo-router';
import { type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { parseMessageParts, type MessagePart } from './messageParts';
import { TaskMetadata } from '../task/TaskMetadata';
import { TaskStatusCircle } from '../task/TaskStatusCircle';
import { useTaskInteraction } from '../task/useTaskInteraction';
import { useTaskNavigation } from '../task/useTaskNavigation';
import { useFoldedState } from '../../state/atoms';
import { selectPage } from '../../state/selectors';
import { useTheme } from '../../theme/theme';
import { radius, stroke } from "../../ui/geometry";

export type RefKind = EntityRef['kind'];
export type ParsedRef = {
	readonly kind: RefKind;
	readonly id: string;
	readonly label: string;
	readonly block: boolean;
};

/** Compatibility parser for consumers needing valid entity references. */
export function parseRefs(text: string): {
	readonly plain: string;
	readonly refs: ParsedRef[];
} {
	return {
		plain: text,
		refs: text.split('\n').flatMap((line, index) =>
			extractRefs(line).map((ref) => ({
				...ref,
				block: classifyRefPlacement(text, index) !== 'chip'
			}))
		)
	};
}

/** Renders a live reference without copying entity data into the historical message. */
export function RefUnfurl(props: {
	readonly refItem: ParsedRef;
	readonly taskLinksOnly?: boolean;
}) {
	const theme = useTheme();
	const folded = useFoldedState();
	const navigation = useTaskNavigation();
	const ref = props.refItem;
	if (ref.kind === 'task') {
		if (ref.block && !props.taskLinksOnly)
			return <TaskBlock taskId={ref.id} label={ref.label} />;
		const task = [...folded.tasks.values()].find((item) => item.id === ref.id);
		return (
			<Pressable
				accessibilityRole='link'
				onPress={() => navigation.openTask(ref.id)}
				style={[styles.chip, { backgroundColor: theme.colors.wash }]}
			>
				<Text style={{ color: theme.colors.ink, fontSize: theme.type.meta }}>
					{task?.title ?? ref.label}
					{task?.deletedAt ? ' (deleted)' : !task ? ' (unavailable)' : ''}
				</Text>
			</Pressable>
		);
	}
	if (ref.kind === 'project') {
		const project = [...folded.projects.values()].find(
			(item) => item.id === ref.id
		);
		if (!project)
			return (
				<Text style={{ color: theme.colors.muted }}>
					{ref.label} (project unavailable)
				</Text>
			);
		return (
			<Link href={`/project/${project.id}/tasks`} asChild>
				<Pressable
					accessibilityRole='link'
					accessibilityLabel={`Open project: ${project.title}${project.archivedAt ? ' (archived)' : ''}`}
					style={[styles.chip, { backgroundColor: theme.colors.wash }]}
				>
					<Text style={{ color: theme.colors.ink }}>
						{project.title}
						{project.archivedAt ? ' (archived)' : ''}
					</Text>
				</Pressable>
			</Link>
		);
	}
	if (ref.kind === 'page') {
		const page = selectPage(folded, ref.id);
		if (!page)
			return (
				<Text style={{ color: theme.colors.muted }}>
					{ref.label} (page unavailable)
				</Text>
			);
		return (
			<Link href={`/page/${page.id}`} asChild>
				<Pressable
					style={[styles.chip, { backgroundColor: theme.colors.wash }]}
				>
					<Text style={{ color: theme.colors.ink }}>{page.title}</Text>
				</Pressable>
			</Link>
		);
	}
	return (
		<Link href={`/chat/${ref.id}`} asChild>
			<Pressable style={[styles.chip, { backgroundColor: theme.colors.wash }]}>
				<Text style={{ color: theme.colors.ink }}>{ref.label}</Text>
			</Pressable>
		</Link>
	);
}

/** Shared controls retain every occurrence and publish only the account's committed task state. */
export function TaskBlock(props: {
	readonly taskId: string;
	readonly label: string;
	readonly commentary?: string;
	readonly prefix?: string;
}) {
	const theme = useTheme();
	const navigation = useTaskNavigation();
	const interaction = useTaskInteraction(props.taskId);
	const task = interaction.task;
	const disabled =
		interaction.pending || interaction.availability !== 'available';
	const completed = task?.status === 'done';
	async function changeStatus() {
		try {
			await interaction.setStatus(completed || task?.status === 'cancelled' ? 'todo' : 'done');
		} catch {
			/* The account coordinator exposes the retryable error to every occurrence. */
		}
	}
	return (
		<View style={[styles.taskContainer, { borderColor: theme.colors.line, backgroundColor: theme.colors.surface }]}>
			<View style={styles.taskRow}>
				{props.prefix?.trim() ? (
					<Text style={{ color: theme.colors.muted, paddingTop: 12 }}>
						{props.prefix.trim()}
					</Text>
				) : null}
				<TaskStatusCircle taskId={props.taskId} fallbackLabel={props.label} />
				<Pressable
					accessibilityRole='link'
					accessibilityLabel={`Open task: ${task?.title ?? props.label}`}
					onPress={() => navigation.openTask(props.taskId)}
					style={styles.taskCopy}
				>
					<Text
						style={{
							color: theme.colors.ink,
							fontSize: theme.type.row,
							fontWeight: '600',
							lineHeight: 24
						}}
					>
						{task?.title ?? props.label}
					</Text>
					{!task || task.deletedAt ? (
						<Text
							style={{
								color: theme.colors.muted,
								fontSize: theme.type.meta,
								marginTop: 3
							}}
						>
							{!task ? 'Task unavailable' : 'Deleted task'}
						</Text>
					) : (
						<>
							<TaskMetadata task={task} />
							<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 3 }}>
								{[
									task.taskCode ?? task.id,
									completed ? 'Completed' : task.status === 'cancelled' ? 'Cancelled' : task.status === 'in_progress' ? 'In progress' : 'To do',
									task.priority && `${task.priority} priority`,
									task.dueDate && `Due ${task.dueDate}`
								].filter(Boolean).join(' · ')}
							</Text>
						</>
					)}
				</Pressable>
			</View>
			{props.commentary ? (
				<Text
					style={{
						marginLeft: 40,
						color: theme.colors.ink,
						fontSize: theme.type.row
					}}
				>
					{props.commentary}
				</Text>
			) : null}
			{interaction.error ? (
				<Pressable
					accessibilityRole='button'
					onPress={() => void changeStatus()}
					disabled={disabled}
				>
					<Text
						accessibilityRole='alert'
						style={{ color: theme.colors.danger, fontSize: theme.type.meta }}
					>
						{interaction.error} Tap to retry.
					</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const INLINE_MARK = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;

function RichText(props: { readonly text: string; readonly style: object }) {
	const chunks = props.text.split(INLINE_MARK);
	return (
		<Text style={props.style}>
			{chunks.map((chunk, index) => {
				if (
					(chunk.startsWith('**') &&
						chunk.endsWith('**') &&
						chunk.length > 4) ||
					(chunk.startsWith('__') && chunk.endsWith('__') && chunk.length > 4)
				) {
					return (
						<Text key={index} style={{ fontWeight: '700' }}>
							{chunk.slice(2, -2)}
						</Text>
					);
				}
				if (
					(chunk.startsWith('*') && chunk.endsWith('*') && chunk.length > 2) ||
					(chunk.startsWith('_') && chunk.endsWith('_') && chunk.length > 2)
				) {
					return (
						<Text key={index} style={{ fontStyle: 'italic' }}>
							{chunk.slice(1, -1)}
						</Text>
					);
				}
				if (chunk.startsWith('`') && chunk.endsWith('`') && chunk.length > 2) {
					return (
						<Text key={index} style={{ fontFamily: 'monospace' }}>
							{chunk.slice(1, -1)}
						</Text>
					);
				}
				return chunk;
			})}
		</Text>
	);
}

export function MessagePartView(props: {
	readonly part: MessagePart;
	readonly taskLinksOnly?: boolean;
}) {
	const theme = useTheme();
	const part = props.part;
	if (part.kind === 'task') {
		return props.taskLinksOnly ? (
			<View style={styles.line}>
				<RefUnfurl
					refItem={{
						kind: 'task',
						id: part.taskId,
						label: part.label,
						block: false
					}}
				/>
				{part.commentary ? (
					<Text style={{ color: theme.colors.ink }}>{part.commentary}</Text>
				) : null}
			</View>
		) : (
			<TaskBlock
				taskId={part.taskId}
				label={part.label}
				commentary={part.commentary}
				prefix={part.prefix}
			/>
		);
	}
	const heading =
		part.block === 'h1'
			? 22
			: part.block === 'h2'
				? 18
				: part.block === 'h3'
					? 16
					: theme.type.row;
	const textStyle = {
		color: part.block === 'quote' ? theme.colors.muted : theme.colors.ink,
		fontSize: heading,
		lineHeight: part.block === 'paragraph' || part.block === 'quote' ? 25 : 28,
		fontWeight:
			part.block === 'h1' || part.block === 'h2' || part.block === 'h3'
				? '700'
				: '400'
	} as const;
	const textual = part.parts.every((item) => item.kind === 'text');
	const plain = part.parts
		.map((item) => (item.kind === 'text' ? item.text : ''))
		.join('');
	if (part.block === 'paragraph' && textual && plain.trim() === '')
		return <View style={styles.blankLine} />;
	const inline = part.parts.map((item, index) =>
		item.kind === 'ref' ? (
			<RefUnfurl key={index} refItem={{ ...item.ref, block: false }} />
		) : (
			<RichText
				key={index}
				text={item.text || ' '}
				style={[textStyle, styles.inlineText]}
			/>
		)
	);
	const body = textual ? (
		<RichText
			text={plain || ' '}
			style={[textStyle, styles.blockText, webTextWrap()]}
		/>
	) : (
		<View style={styles.line}>{inline}</View>
	);
	if (part.block === 'bullet' || part.block === 'ordered') {
		return (
			<View style={styles.listItem}>
				<Text
					style={{
						color: theme.colors.pine,
						fontSize: theme.type.row,
						lineHeight: 25
					}}
				>
					{part.block === 'ordered' ? part.marker : '•'}
				</Text>
				<View style={styles.listCopy}>{body}</View>
			</View>
		);
	}
	if (part.block === 'quote') {
		return (
			<View style={[styles.quote, { borderLeftColor: theme.colors.pine }]}>
				{body}
			</View>
		);
	}
	return (
		<View
			style={part.block !== 'paragraph' ? styles.headingBlock : styles.block}
		>
			{body}
		</View>
	);
}

type LinePart = Extract<MessagePart, { kind: 'line' }>;

function webTextWrap(): object | null {
	if (Platform.OS !== 'web') return null;
	return {
		display: 'block',
		whiteSpace: 'pre-wrap',
		overflowWrap: 'anywhere',
		width: '100%'
	};
}

function isPlainParagraph(part: LinePart) {
	return (
		part.block === 'paragraph' &&
		part.parts.length === 1 &&
		part.parts[0]?.kind === 'text'
	);
}

/** Joins ordinary paragraphs so newlines stay inside one wrapping text run. */
export function MessageLines(props: {
	readonly parts: readonly LinePart[];
	readonly taskLinksOnly?: boolean;
}) {
	const theme = useTheme();
	const textStyle = {
		color: theme.colors.ink,
		fontSize: theme.type.row,
		lineHeight: 24,
		maxWidth: '100%' as const
	};
	const nodes: ReactNode[] = [];
	let buffer: LinePart[] = [];
	function flush() {
		const first = buffer[0];
		if (!first) return;
		const text = buffer
			.map((part) => (part.parts[0]?.kind === 'text' ? part.parts[0].text : ''))
			.join('\n');
		nodes.push(
			<View key={first.index} style={styles.block}>
				<RichText
					text={text.length > 0 ? text : ' '}
					style={[textStyle, webTextWrap()]}
				/>
			</View>
		);
		buffer = [];
	}
	for (const part of props.parts) {
		if (isPlainParagraph(part)) {
			buffer.push(part);
			continue;
		}
		flush();
		nodes.push(
			<MessagePartView
				key={part.index}
				part={part}
				taskLinksOnly={props.taskLinksOnly}
			/>
		);
	}
	flush();
	return <View style={styles.lines}>{nodes}</View>;
}

/** Shared parser also renders compact messages outside the virtualized permanent thread. */
export function MessageWithRefs(props: {
	readonly text: string;
	readonly taskLinksOnly?: boolean;
}) {
	const parts = parseMessageParts(props.text);
	const nodes: ReactNode[] = [];
	let lines: LinePart[] = [];
	function flush() {
		const first = lines[0];
		if (!first) return;
		const batch = lines;
		lines = [];
		nodes.push(
			<MessageLines
				key={first.index}
				parts={batch}
				taskLinksOnly={props.taskLinksOnly}
			/>
		);
	}
	for (const part of parts) {
		if (part.kind === 'line') {
			lines.push(part);
			continue;
		}
		flush();
		nodes.push(
			<MessagePartView
				key={part.index}
				part={part}
				taskLinksOnly={props.taskLinksOnly}
			/>
		);
	}
	flush();
	return <View style={{ gap: 6, width: '100%', minWidth: 0 }}>{nodes}</View>;
}

const styles = StyleSheet.create({
	chip: {
		borderRadius: radius.round,
		paddingHorizontal: 7,
		paddingVertical: 4,
		alignSelf: 'flex-start'
	},
	line: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		alignItems: 'flex-start',
		width: '100%',
		maxWidth: '100%',
		minWidth: 0,
		gap: 4
	},
	lines: { width: '100%', maxWidth: '100%', minWidth: 0, gap: 4 },
	block: { width: '100%', maxWidth: '100%', minWidth: 0 },
	headingBlock: { width: '100%', maxWidth: '100%', minWidth: 0, marginTop: 8 },
	blockText: { width: '100%', maxWidth: '100%', alignSelf: 'stretch' },
	inlineText: { maxWidth: '100%', flexShrink: 1, minWidth: 0 },
	blankLine: { height: 12 },
	listItem: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		gap: 8,
		width: '100%',
		maxWidth: '100%',
		minWidth: 0
	},
	listCopy: { flex: 1, minWidth: 0, maxWidth: '100%' },
	quote: { borderLeftWidth: stroke.emphasis, paddingLeft: 12, width: '100%' },
	taskContainer: {
		width: '100%',
		maxWidth: 480,
		marginVertical: 4,
		paddingVertical: 6,
		paddingRight: 12,
		borderWidth: stroke.outline,
		borderRadius: radius.card
	},
	taskRow: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		width: '100%',
		minHeight: 48
	},
	taskCopy: {
		flex: 1,
		minWidth: 0,
		justifyContent: 'center',
		minHeight: 48,
		paddingVertical: 5
	}
});
