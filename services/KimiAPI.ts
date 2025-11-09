import { Notice } from 'obsidian';
import { AIServiceInterface, AIMessage } from './AIServiceInterface';
import { BaseAIService } from './BaseAIService';

export interface KimiResponse {
	choices: Array<{
		message: {
			content: string;
		};
	}>;
}

export class KimiAPIService extends BaseAIService implements AIServiceInterface {
	private apiKey: string;
	private apiEndpoint: string;
	private model: string;

	constructor(apiKey: string, apiEndpoint: string, model: string = 'moonshot-v1-8k') {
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
			new Notice('请先在设置中配置 Kimi API Key');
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
				console.error('Kimi API Error:', errorText);
				throw new Error(`API 请求失败: ${response.status} ${response.statusText}`);
			}

			const data: KimiResponse = await response.json();
			
			if (data.choices && data.choices.length > 0) {
				return data.choices[0].message.content;
			} else {
				throw new Error('API 返回数据格式错误');
			}
		} catch (error) {
			console.error('Kimi API request failed:', error);
			new Notice('API 调用失败: ' + error.message);
			throw error;
		}
	}

	async analyzeRisk(planContent: string, historicalErrors: string[]): Promise<string> {
		return super.analyzeRisk(planContent, historicalErrors);
	}

	async generateActionPlan(errorDescription: string, analysis: any): Promise<string> {
		return super.generateActionPlan(errorDescription, analysis);
	}

	async generateActionPlanWithCustomPrompt(errorDescription: string, analysis: any, customPrompt: string): Promise<string> {
		return super.generateActionPlanWithCustomPrompt(errorDescription, analysis, customPrompt);
	}

	/**
	 * 全量压缩：分析所有错误记录，生成压缩摘要
	 */
	async compressAllErrors(errorRecords: any[]): Promise<string> {
		return super.compressAllErrors(errorRecords);
	}

	/**
	 * 增量压缩：基于历史压缩数据，压缩新增的错误记录
	 */
	async compressIncrementalErrors(historicalCompressed: any[], newErrorRecords: any[]): Promise<string> {
		return super.compressIncrementalErrors(historicalCompressed, newErrorRecords);
	}

	protected getCompressionModel(mode: 'full' | 'incremental'): string | undefined {
		return mode === 'full' ? 'moonshot-v1-32k' : undefined;
	}

	protected getHistoricalSample<T>(historicalCompressed: T[]): T[] {
		return historicalCompressed;
	}
}

