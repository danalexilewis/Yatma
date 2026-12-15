import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { searchConversation, type ConversationMessageHit } from './searchConversation';
import { useTaskNavigation } from '../task/useTaskNavigation';
import { useAppStore } from '../../state/atoms';
import { useAssistantName, useTheme } from '../../theme/theme';
import { radius, stroke } from "../../ui/geometry";

/** Local /search results. A message opens that point in the transcript; a task opens the task. */
export function ConversationSearch(props: {
	readonly query: string;
	readonly onClose: () => void;
	readonly onOpenMessage: (hit: ConversationMessageHit) => void;
}) {
	const theme = useTheme();
	const assistantName = useAssistantName();
	const store = useAppStore();
	const navigation = useTaskNavigation();
	const results = searchConversation(store.state.folded, props.query);
	const nothing = results.tasks.length === 0 && results.messages.length === 0;
	return (
		<View style={styles.column}>
			<View
				accessibilityLabel={`Search results for ${props.query}`}
				style={[
					styles.panel,
					{ backgroundColor: theme.colors.surface, borderColor: theme.colors.line }
				]}
			>
				<View style={styles.bar}>
					<Text
						style={{ color: theme.colors.ink, fontWeight: '700', flex: 1 }}
						numberOfLines={1}
					>
						Results for “{props.query}”
					</Text>
					<Pressable
						accessibilityRole='button'
						accessibilityLabel='Close search results'
						onPress={props.onClose}
						style={styles.close}
					>
						<Text style={{ color: theme.colors.pine, fontWeight: '600' }}>Close</Text>
					</Pressable>
				</View>
				{nothing ? (
					<Text style={[styles.help, { color: theme.colors.muted }]}>
						Nothing in past conversations or tasks matches this.
					</Text>
				) : (
					<ScrollView style={styles.results} keyboardShouldPersistTaps='handled'>
						{results.tasks.length > 0 ? (
							<Text style={[styles.section, { color: theme.colors.muted }]}>Tasks</Text>
						) : null}
						{results.tasks.map((hit) => (
							<Pressable
								key={hit.taskId}
								accessibilityRole='link'
								accessibilityLabel={`${hit.title}. ${hit.context}`}
								onPress={() => navigation.openTask(hit.taskId)}
								style={styles.hit}
							>
								<Text
									numberOfLines={2}
									style={{ color: theme.colors.ink, fontWeight: '600' }}
								>
									{hit.title}
								</Text>
								<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
									{hit.context}
								</Text>
							</Pressable>
						))}
						{results.messages.length > 0 ? (
							<Text style={[styles.section, { color: theme.colors.muted }]}>
								Conversations
							</Text>
						) : null}
						{results.messages.map((hit) => (
							<Pressable
								key={`${hit.chatId}:${hit.messageId}`}
								accessibilityRole='link'
								accessibilityLabel={`${hit.snippet}. ${roleLabel(hit.role, assistantName)}. ${hit.chatTitle}`}
								onPress={() => props.onOpenMessage(hit)}
								style={styles.hit}
							>
								<Text numberOfLines={3} style={{ color: theme.colors.ink, lineHeight: 20 }}>
									{hit.snippet}
								</Text>
								<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
									{roleLabel(hit.role, assistantName)} · {formatWhen(hit.at)} · {hit.chatTitle}
								</Text>
							</Pressable>
						))}
						{results.tasksTruncated || results.messagesTruncated ? (
							<Text style={[styles.help, { color: theme.colors.muted }]}>
								Showing the closest matches. Add another word to narrow them.
							</Text>
						) : null}
					</ScrollView>
				)}
			</View>
		</View>
	);
}

function roleLabel(role: ConversationMessageHit['role'], assistantName: string) {
	if (role === 'user') return 'You';
	if (role === 'assistant') return assistantName;
	return 'Note';
}

function formatWhen(at: string) {
	const date = new Date(at);
	if (Number.isNaN(date.getTime())) return at;
	return date.toLocaleString([], {
		day: 'numeric',
		month: 'short',
		hour: 'numeric',
		minute: '2-digit'
	});
}

const styles = StyleSheet.create({
	column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
	panel: {
		borderWidth: stroke.outline,
		borderRadius: radius.overlay,
		marginHorizontal: 16,
		marginBottom: 8,
		overflow: 'hidden'
	},
	bar: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingLeft: 12,
		paddingRight: 4,
		minHeight: 44
	},
	close: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
	results: { maxHeight: 320 },
	section: {
		fontSize: 12,
		fontWeight: '700',
		paddingHorizontal: 12,
		paddingTop: 8,
		paddingBottom: 2
	},
	hit: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, gap: 3 },
	help: { fontSize: 13, lineHeight: 18, paddingHorizontal: 12, paddingBottom: 12 }
});
