/**
 * AI服务通用接口
 * 所有AI提供商都需要实现这个接口
 */
export interface AIMessage {
	role: 'system' | 'user' | 'assistant';
	content: string;
}

export interface AIServiceInterface {
	/**
	 * 基础对话方法
	 */
	chat(messages: AIMessage[], model?: string): Promise<string>;

	/**
	 * 风险分析
	 */
	analyzeRisk(planContent: string, historicalErrors: string[]): Promise<string>;



	/**
	 * 认知偏误分析
	 */
	analyzeCognitiveBias(errorDescription: string): Promise<string>;

	/**
	 * 生成行动计划
	 */
	generateActionPlan(errorDescription: string, analysis: any): Promise<string>;

	/**
	 * 使用自定义提示词生成行动计划
	 */
	generateActionPlanWithCustomPrompt(errorDescription: string, analysis: any, customPrompt: string): Promise<string>;

	/**
	 * 全量压缩错误记录
	 */
	compressAllErrors(errorRecords: any[]): Promise<string>;

	/**
	 * 增量压缩错误记录
	 */
	compressIncrementalErrors(historicalCompressed: any[], newErrorRecords: any[]): Promise<string>;

	/**
	 * 更新配置
	 */
	updateConfig(apiKey: string, endpoint: string, model?: string): void;
}

/**
 * AI服务提供商类型
 */
export enum AIProvider {
	KIMI = 'kimi',
	OPENAI = 'openai',
	CLAUDE = 'claude',
	QWEN = 'qwen',
	DEEPSEEK = 'deepseek'
}

/**
 * AI服务配置
 */
export interface AIServiceConfig {
	provider: AIProvider;
	apiKey: string;
	apiEndpoint: string;
	model: string;
}

