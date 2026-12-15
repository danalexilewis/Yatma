import { DEFAULT_CHAT_MODEL, isOpenRouterModel, type OpenRouterModel, type ModelSettings, type SaveModelSettings } from '@yatma/core';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useAppStore } from '../../state/atoms';
import { useSyncStatus } from '../../state/syncStatusAtom';
import { getSyncEngine } from '../../sync/engine';
import { useTheme } from '../../theme/theme';
import { ChoiceMenu } from '../../ui/ChoiceMenu';
import { CHAT_MODEL_CHOICES } from './chatModels';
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
	if (accountId) throw new Error('Connect your Cloudflare workspace first.');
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
	const [model, setModel] = useState<string>(DEFAULT_CHAT_MODEL);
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
		if (state.accountId && !getSyncEngine()) return;
		void modelSettingsClient(state.accountId)
			.getModelSettings()
			.then((result) => {
				if (generation.current !== current) return;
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

	async function chooseModel(nextModel: OpenRouterModel) {
		if (busy || nextModel === model) return;
		if (state.accountId || getSyncEngine()) {
			setModel(nextModel);
			setNotice("Enter your OpenRouter key and save to change the model.");
			return;
		}
		const previous = model;
		const current = generation.current;
		setModel(nextModel);
		if (apiKey.trim() || settings?.source !== 'personal') return;
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			const stored = await readLocalOpenRouterCredentials(state.accountId);
			if (!stored || generation.current !== current || getSyncEngine()) return;
			const result = await modelSettingsClient(
				state.accountId
			).saveModelSettings({
				apiKey: stored.apiKey,
				model: nextModel
			});
			if (generation.current !== current) return;
			setSettings(result);
			setModel(result.model);
			setApiKey('');
			setNotice('New chat requests will use this model.');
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
			let result: ModelSettings;
			if (remove) result = await client.removeModelSettings();
			else if (isOpenRouterModel(model)) {
				result = await client.saveModelSettings({ apiKey: apiKey.trim(), model });
			} else return;
			if (generation.current !== current) return;
			setSettings(result);
			setModel(result.model);
			setApiKey('');
			setNotice(
				remove
					? 'Personal key removed.'
					: engine
						? 'Key saved. New chat requests will use it.'
						: 'Key saved on this device.'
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
	const localOnly = !engineOn && state.accountId === null;
	const selectedModel = CHAT_MODEL_CHOICES.find((choice) => choice.id === model);
	const canSave =
		apiKey.trim().length >= 16 &&
		!!selectedModel &&
		!busy &&
		(localOnly || (connected && settings?.canSaveKey === true));
	const inputStyle = {
		color: theme.colors.ink,
		borderColor: theme.colors.inputBorder,
		borderWidth: stroke.outline,
		borderRadius: radius.control,
		minHeight: 48,
		padding: 10
	};
	return (
		<View style={{ gap: 10 }}>
			<Text style={{ color: theme.colors.ink }}>
				{localOnly
					? settings?.source === 'personal'
						? 'Using an OpenRouter key stored on this device.'
						: 'Save an OpenRouter key on this device to enable AI chat.'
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
					? 'Chat sends your messages, workspace context and requested tool results to OpenRouter. Your key stays out of task files and exports. OpenRouter bills your account.'
					: 'Your Cloudflare Worker encrypts your key and keeps it out of synced tasks and exports. OpenRouter processes your requests and bills you directly.'}
			</Text>
			<Text style={{ color: theme.colors.ink, fontWeight: '600', marginTop: 8 }}>OpenRouter API key</Text>
			<TextInput
				accessibilityLabel='OpenRouter API key'
				placeholder='Paste your key'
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
			<Text style={{ color: theme.colors.ink, fontWeight: '600', marginTop: 8 }}>Chat model</Text>
			<ChoiceMenu
				field
				disabled={busy}
				accessibilityLabel='OpenRouter model'
				label={selectedModel?.label ?? 'Choose a model'}
				groups={[
					{
						title: 'Input / output per million tokens',
						options: CHAT_MODEL_CHOICES.map((choice) => ({
							label: choice.menuLabel,
							selected: choice.id === model,
							onPress: () => void chooseModel(choice.id)
						}))
					}
				]}
			/>
			<Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
				{selectedModel?.detail ?? 'Your previous model is unavailable. Choose a low-cost model to resume chat.'}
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
					justifyContent: "center",
					minHeight: 48,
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
					style={{ minHeight: 48, justifyContent: 'center' }}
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
