import { Notice } from 'obsidian';
import { AIServiceInterface, AIMessage } from './AIServiceInterface';
import { BaseAIService } from './BaseAIService';

interface QwenResponse {
	output: {
		choices: Array<{
			message: {
				content: string;
			};
		}>;
	};
}

export class QwenService extends BaseAIService implements AIServiceInterface {
	private apiKey: string;
	private apiEndpoint: string;
	private model: string;

	constructor(apiKey: string, apiEndpoint: string = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', model: string = 'qwen-plus') {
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
			new Notice('请先在设置中配置通义千问 API Key');
			throw new Error('API Key 未配置');
		}

		try {
			const response = await fetch(this.apiEndpoint, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${this.apiKey}`
				},
				body: JSON.stringify({
					model: useModel,
					messages: messages,
					temperature: 0.3
				})
			});

			if (!response.ok) {
				const errorText = await response.text();
				console.error('Qwen API Error:', errorText);
				throw new Error(`API 请求失败: ${response.status} ${response.statusText}`);
			}

			const data: any = await response.json();
			
			// Qwen兼容模式使用OpenAI格式
			if (data.choices && data.choices.length > 0) {
				return data.choices[0].message.content;
			} else {
				throw new Error('API 返回数据格式错误');
			}
		} catch (error) {
			console.error('Qwen API request failed:', error);
			new Notice('通义千问 API 调用失败: ' + error.message);
			throw error;
		}
	}
}

