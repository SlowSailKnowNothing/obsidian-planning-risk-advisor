import { AIServiceInterface, AIProvider, AIServiceConfig } from './AIServiceInterface';
import { KimiAPIService } from './KimiAPI';
import { OpenAIService } from './OpenAIService';
import { ClaudeService } from './ClaudeService';
import { QwenService } from './QwenService';
import { DeepSeekService } from './DeepSeekService';

/**
 * AI服务工厂
 * 根据配置创建对应的AI服务实例
 */
export class AIServiceFactory {
	private static readonly FALLBACK_PROVIDER = AIProvider.KIMI;

	private static readonly PROVIDER_CATALOG: Record<AIProvider, {
		endpoint: string;
		defaultModel: string;
		models: Record<string, string>;
	}> = {
		[AIProvider.KIMI]: {
			endpoint: 'https://api.moonshot.cn/v1/chat/completions',
			defaultModel: 'moonshot-v1-8k',
			models: {
				'kimi-latest-8k': '8K上下文，响应快速，日常使用',
				'kimi-latest-32k': '32K上下文，适合中等规模分析',
				'moonshot-v1-auto': '自动选择最优模型',
				'kimi-k2-0905-preview': '新一代模型，推理能力增强（预览版）'
			}
		},
		[AIProvider.OPENAI]: {
			endpoint: 'https://api.openai.com/v1/chat/completions',
			defaultModel: 'gpt-4o-mini',
			models: {
				'gpt-4o': '最新旗舰模型，多模态能力',
				'gpt-4o-mini': '轻量旗舰，性价比最高',
				'gpt-4-turbo': '128K上下文，性能优化',
				'gpt-4': '经典GPT-4，推理能力强',
				'gpt-3.5-turbo': '速度快，成本低',
				'o1-preview': 'OpenAI o1系列，增强推理',
				'o1-mini': 'o1轻量版，快速推理',
				'o3-mini': 'o3系列预览版'
			}
		},
		[AIProvider.CLAUDE]: {
			endpoint: 'https://api.anthropic.com/v1/messages',
			defaultModel: 'claude-3-5-sonnet-20241022',
			models: {
				'claude-3-5-sonnet-20241022': '最新Sonnet，综合能力最强',
				'claude-3-5-haiku-20241022': '最新Haiku，超快响应',
				'claude-3-opus-20240229': 'Opus旗舰，最强推理',
				'claude-3-sonnet-20240229': 'Sonnet经典版',
				'claude-3-haiku-20240307': 'Haiku经典版，速度最快'
			}
		},
		[AIProvider.QWEN]: {
			endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
			defaultModel: 'qwen-plus',
			models: {
				'qwen-plus': '高性价比，推荐使用',
				'qwen-plus-latest': 'Plus最新版',
				'qwen-turbo': '极速响应，成本最低',
				'qwen-turbo-latest': 'Turbo最新版',
				'qwen-max': '旗舰模型，能力最强',
				'qwen-max-latest': 'Max最新版',
				'qwen-max-longcontext': '超长上下文支持',
				'qwen2.5-72b-instruct': '720亿参数开源模型',
				'qwen2.5-32b-instruct': '320亿参数',
				'qwen2.5-14b-instruct': '140亿参数',
				'qwen2.5-7b-instruct': '70亿参数，速度快'
			}
		},
		[AIProvider.DEEPSEEK]: {
			endpoint: 'https://api.deepseek.com/v1/chat/completions',
			defaultModel: 'deepseek-chat',
			models: {
				'deepseek-chat': '通用对话模型，推荐使用',
				'deepseek-reasoner': '增强推理能力版本',
				'deepseek-coder': '代码专用模型'
			}
		}
	};
	/**
	 * 创建AI服务实例
	 */
	static createService(config: AIServiceConfig): AIServiceInterface {
		console.log(`🏭 [AI工厂] 创建${config.provider}服务，模型: ${config.model}`);
		
		switch (config.provider) {
			case AIProvider.KIMI:
				return new KimiAPIService(config.apiKey, config.apiEndpoint, config.model);
			
			case AIProvider.OPENAI:
				return new OpenAIService(config.apiKey, config.apiEndpoint, config.model);
			
			case AIProvider.CLAUDE:
				return new ClaudeService(config.apiKey, config.apiEndpoint, config.model);
			
			case AIProvider.QWEN:
				return new QwenService(config.apiKey, config.apiEndpoint, config.model);
			
			case AIProvider.DEEPSEEK:
				return new DeepSeekService(config.apiKey, config.apiEndpoint, config.model);
			
			default:
				console.warn(`⚠️ 未知的AI提供商: ${config.provider}，使用默认Kimi服务`);
				return new KimiAPIService(config.apiKey, config.apiEndpoint, config.model);
		}
	}

	/**
	 * 获取提供商的默认配置
	 */
	static getDefaultConfig(provider: AIProvider): { endpoint: string; model: string } {
		const catalog = this.PROVIDER_CATALOG[provider] ?? this.PROVIDER_CATALOG[this.FALLBACK_PROVIDER];
		return {
			endpoint: catalog.endpoint,
			model: catalog.defaultModel
		};
	}

	/**
	 * 获取提供商的可用模型列表
	 */
	static getAvailableModels(provider: AIProvider): string[] {
		const catalog = this.PROVIDER_CATALOG[provider];
		return catalog ? Object.keys(catalog.models) : [];
	}

	/**
	 * 获取提供商的显示名称
	 */
	static getProviderDisplayName(provider: AIProvider): string {
		switch (provider) {
			case AIProvider.KIMI:
				return 'Kimi (月之暗面)';
			case AIProvider.OPENAI:
				return 'OpenAI (GPT)';
			case AIProvider.CLAUDE:
				return 'Claude (Anthropic)';
			case AIProvider.QWEN:
				return '通义千问 (阿里云)';
			case AIProvider.DEEPSEEK:
				return 'DeepSeek';
			default:
				return provider;
		}
	}

	/**
	 * 获取模型的简短描述
	 */
	static getModelDescription(provider: AIProvider, model: string): string {
		const catalog = this.PROVIDER_CATALOG[provider];
		return catalog?.models[model] ?? '自定义模型';
	}
}

