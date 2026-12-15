import type { ModelSettings, SaveModelSettings } from '@yatma/core';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useAppStore } from '../../state/atoms';
import { useSyncStatus } from '../../state/syncStatusAtom';
import { getSyncEngine } from '../../sync/engine';
import { useTheme } from '../../theme/theme';
import { ChoiceMenu } from '../../ui/ChoiceMenu';
import {
	CHAT_MODEL_CHOICES,
	DEFAULT_CHAT_MODEL,
	chatModelChoice,
	chatModelMenuLabel
} from './chatModels';
import {
	getLocalModelSettings,
	readLocalOpenRouterCredentials,
	removeLocalModelSettings,
	saveLocalModelSettings
} from './localModelSettings';
import { radius, stroke } from "../../ui/geometry";

function modelSettingsClient(accountId: string | null) {
	const engine = getSyncEngine();
	if (engine) return engine.client;
	return {
		getModelSettings: () => getLocalModelSettings(accountId),
		saveModelSettings: (input: SaveModelSettings) =>
			saveLocalModelSettings(accountId, input),
		removeModelSettings: () => removeLocalModelSettings(accountId)
	};
}

/** Browser and native settings use the Worker when connected, otherwise this device. */
export function ModelSettingsPanel() {
	const theme = useTheme();
	const { state } = useAppStore();
	const connection = useSyncStatus();
	const [settings, setSettings] = useState<ModelSettings | null>(null);
	const [apiKey, setApiKey] = useState('');
	const [model, setModel] = useState(DEFAULT_CHAT_MODEL);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const generation = useRef(0);
	const mountedAccount = useRef(state.accountId);
	if (mountedAccount.current !== state.accountId) {
		mountedAccount.current = state.accountId;
		generation.current++;
	}

	useEffect(() => {
		const current = ++generation.current;
		setSettings(null);
		setApiKey('');
		setModel(DEFAULT_CHAT_MODEL);
		setBusy(false);
		setNotice(null);
		setError(null);
		void modelSettingsClient(state.accountId)
			.getModelSettings()
			.then(async (result) => {
				if (generation.current !== current) return;
				const engine = getSyncEngine();
				if (engine && result.source === 'missing') {
					const local = await readLocalOpenRouterCredentials(state.accountId);
					if (generation.current !== current) return;
					if (local) {
						const promoted = await engine.client.saveModelSettings({
							apiKey: local.apiKey,
							model: local.model
						});
						if (generation.current !== current) return;
						setSettings(promoted);
						setModel(promoted.model);
						return;
					}
				}
				setSettings(result);
				setModel(result.model);
			})
			.catch(() => {
				if (generation.current === current)
					setError(
						'Could not load AI settings. Reconnect or refresh to retry.'
					);
			});
		return () => {
			generation.current++;
		};
	}, [state.accountId, connection]);

	async function chooseModel(nextModel: string) {
		if (busy || nextModel === model) return;
		const previous = model;
		const current = generation.current;
		setModel(nextModel);
		const typedKey = apiKey.trim();
		const stored =
			typedKey.length >= 16
				? null
				: await readLocalOpenRouterCredentials(state.accountId);
		const key = typedKey.length >= 16 ? typedKey : stored?.apiKey;
		if (!key || generation.current !== current) return;
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			const result = await modelSettingsClient(
				state.accountId
			).saveModelSettings({
				apiKey: key,
				model: nextModel
			});
			if (generation.current !== current) return;
			setSettings(result);
			setModel(result.model);
			setApiKey('');
			setNotice(`Using ${chatModelChoice(result.model).label} for new chat.`);
		} catch {
			if (generation.current !== current) return;
			setModel(previous);
			setError('Could not save the model. Check the key, then try again.');
		} finally {
			if (generation.current === current) setBusy(false);
		}
	}

	async function update(remove: boolean) {
		if (busy) return;
		const current = generation.current;
		const engine = getSyncEngine();
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			const client = modelSettingsClient(state.accountId);
			const result = remove
				? await client.removeModelSettings()
				: await client.saveModelSettings({
						apiKey: apiKey.trim(),
						model: model.trim()
					});
			if (generation.current !== current) return;
			setSettings(result);
			setModel(result.model);
			setApiKey('');
			setNotice(
				remove
					? 'Personal key removed.'
					: engine
						? 'Key saved. New chat requests will use it.'
						: 'Key saved on this device for local development.'
			);
		} catch {
			if (generation.current === current)
				setError(
					'Could not save AI settings. Check the key and model, then reconnect and retry.'
				);
		} finally {
			if (generation.current === current) setBusy(false);
		}
	}

	const engineOn = Boolean(getSyncEngine());
	const connected = connection === 'connected' && engineOn;
	const localOnly = !engineOn;
	const selectedModel = chatModelChoice(model);
	const modelOptions = [
		...CHAT_MODEL_CHOICES,
		...(CHAT_MODEL_CHOICES.some((choice) => choice.id === model)
			? []
			: [selectedModel])
	];
	const canSave =
		apiKey.trim().length >= 16 &&
		model.trim().includes('/') &&
		!busy &&
		(localOnly || (connected && settings?.canSaveKey === true));
	const inputStyle = {
		color: theme.colors.ink,
		borderColor: theme.colors.line,
		borderWidth: stroke.outline,
		borderRadius: radius.control,
		minHeight: 44,
		padding: 10
	};
	return (
		<View style={{ gap: 10 }}>
			<Text style={{ color: theme.colors.ink }}>
				{localOnly
					? settings?.source === 'personal'
						? 'Using an OpenRouter key stored on this device.'
						: 'Save an OpenRouter key on this device for local development.'
					: !connected
						? 'Connecting to the Worker to configure AI chat.'
						: settings?.source === 'personal'
							? 'Using your OpenRouter key.'
							: settings?.source === 'server'
								? "Using the server's OpenRouter key."
								: settings
									? 'Add an OpenRouter key to enable AI chat.'
									: 'Loading AI settings…'}
			</Text>
			<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
				{localOnly
					? 'Local development keeps the key on this device. Set EXPO_PUBLIC_SYNC_URL to a STAGE=dev Worker to send chat without signing in.'
					: 'The Cloudflare Worker runs chat. Your key is encrypted on the server for this account; it is never included in synced tasks or exports. OpenRouter bills your account for usage.'}
			</Text>
			<TextInput
				accessibilityLabel='OpenRouter API key'
				placeholder='OpenRouter API key'
				placeholderTextColor={theme.colors.muted}
				value={apiKey}
				onChangeText={setApiKey}
				secureTextEntry
				autoCapitalize='none'
				autoCorrect={false}
				autoComplete='off'
				editable={!busy}
				style={inputStyle}
			/>
			<ChoiceMenu
				field
				disabled={busy}
				accessibilityLabel='OpenRouter model'
				label={selectedModel.label}
				groups={[
					{
						title: 'Input / output per million tokens',
						options: modelOptions.map((choice) => ({
							label: chatModelMenuLabel(choice),
							selected: choice.id === model,
							onPress: () => void chooseModel(choice.id)
						}))
					}
				]}
			/>
			<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
				{selectedModel.detail}
			</Text>
			{connected && settings && !settings.canSaveKey ? (
				<Text style={{ color: theme.colors.danger }}>
					The server needs key-storage configuration before you can save a
					personal key.
				</Text>
			) : null}
			<Pressable
				accessibilityRole='button'
				disabled={!canSave}
				onPress={() => void update(false)}
				style={{
					backgroundColor: theme.colors.pine,
					borderRadius: radius.control,
					padding: 12,
					minHeight: 44,
					opacity: canSave ? 1 : 0.5
				}}
			>
				<Text
					style={{
						color: theme.colors.onPine,
						textAlign: 'center',
						fontWeight: '600'
					}}
				>
					{busy ? 'Saving…' : 'Save API key'}
				</Text>
			</Pressable>
			{settings?.source === 'personal' ? (
				<Pressable
					accessibilityRole='button'
					disabled={busy}
					onPress={() => void update(true)}
					style={{ minHeight: 44, justifyContent: 'center' }}
				>
					<Text style={{ color: theme.colors.danger }}>
						Remove personal key
					</Text>
				</Pressable>
			) : null}
			{error ? (
				<Text accessibilityRole='alert' style={{ color: theme.colors.danger }}>
					{error}
				</Text>
			) : null}
			{notice ? (
				<Text
					accessibilityLiveRegion='polite'
					style={{ color: theme.colors.muted }}
				>
					{notice}
				</Text>
			) : null}
		</View>
	);
}
