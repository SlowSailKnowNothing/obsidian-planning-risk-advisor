import { Notice } from 'obsidian';
import { AIServiceInterface, AIMessage } from './AIServiceInterface';
import { BaseAIService } from './BaseAIService';

interface ClaudeResponse {
	content: Array<{
		type: string;
		text: string;
	}>;
}

export class ClaudeService extends BaseAIService implements AIServiceInterface {
	private apiKey: string;
	private apiEndpoint: string;
	private model: string;

	constructor(apiKey: string, apiEndpoint: string = 'https://api.anthropic.com/v1/messages', model: string = 'claude-3-5-sonnet-20241022') {
		super();
		this.apiKey = apiKey;
		this.apiEndpoint = apiEndpoint;
		this.model = model;
	}

	updateConfig(apiKey: string, apiEndpoint: string, model?: string) {
		this.apiKey = apiKey;
		this.apiEndpoint = apiEndpoint;
		if (model) {
			this.model = model;
		}
	}

	async chat(messages: AIMessage[], model?: string): Promise<string> {
		const useModel = model || this.model;
		if (!this.apiKey) {
			new Notice('请先在设置中配置 Claude API Key');
			throw new Error('API Key 未配置');
		}

		try {
			// Claude API 需要单独处理 system 消息
			const systemMessage = messages.find(m => m.role === 'system');
			const userMessages = messages.filter(m => m.role !== 'system');

			const response = await fetch(this.apiEndpoint, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'x-api-key': this.apiKey,
					'anthropic-version': '2023-06-01'
				},
				body: JSON.stringify({
					model: useModel,
					max_tokens: 4096,
					temperature: 0.3,
					system: systemMessage ? systemMessage.content : undefined,
					messages: userMessages
				})
			});

			if (!response.ok) {
				const errorText = await response.text();
				console.error('Claude API Error:', errorText);
				throw new Error(`API 请求失败: ${response.status} ${response.statusText}`);
			}

			const data: ClaudeResponse = await response.json();
			
			if (data.content && data.content.length > 0) {
				return data.content[0].text;
			} else {
				throw new Error('API 返回数据格式错误');
			}
		} catch (error) {
			console.error('Claude API request failed:', error);
			new Notice('Claude API 调用失败: ' + error.message);
			throw error;
		}
	}
}

