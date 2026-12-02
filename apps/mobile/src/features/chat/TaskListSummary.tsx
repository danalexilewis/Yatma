import { TaskId } from '@yatma/core';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { TaskListSummaryRow } from './backlogList';
import { useFoldedState } from '../../state/atoms';
import { useTheme } from '../../theme/theme';

/** Earlier task lists fold to a quiet disclosure, not a card. */
export function TaskListSummary(props: {
	readonly row: TaskListSummaryRow;
	readonly onToggle: () => void;
}) {
	const theme = useTheme();
	const folded = useFoldedState();
	const count = props.row.taskIds.length;
	const done = props.row.taskIds.filter(
		(taskId) => folded.tasks.get(taskId as TaskId)?.status === 'done'
	).length;
	const title = `${count} ${count === 1 ? 'task' : 'tasks'}`;
	const label = done > 0 ? `${title} · ${done} done` : title;
	const action = props.row.expanded ? 'Hide list' : 'Show list';
	return (
		<Pressable
			accessibilityRole='button'
			accessibilityLabel={`${label}. ${action}`}
			accessibilityState={{ expanded: props.row.expanded }}
			onPress={props.onToggle}
			hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
			style={({ pressed }) => [styles.hit, { opacity: pressed ? 0.6 : 1 }]}
		>
			<Ionicons
				name={props.row.expanded ? 'chevron-down' : 'chevron-forward'}
				size={14}
				color={theme.colors.muted}
			/>
			<Text
				style={{
					color: theme.colors.muted,
					fontSize: theme.type.meta,
					lineHeight: 16
				}}
			>
				{label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	hit: {
		minHeight: 32,
		alignSelf: 'flex-start',
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		paddingRight: 8
	}
});
