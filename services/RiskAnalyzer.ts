import { AIServiceInterface } from './AIServiceInterface';
import { ErrorScanner, ErrorRecord } from './ErrorScanner';
import { ProfileManager } from './ProfileManager';

export interface RiskAnalysisResult {
	risks: Risk[];
	aiAnalysis: string;
	relatedErrors: ErrorRecord[];
	timestamp: Date;
}

export interface Risk {
	level: 'high' | 'medium' | 'low';
	title: string;
	description: string;
	relatedError: ErrorRecord;
	suggestion: string;
}

export class RiskAnalyzer {
	private aiService: AIServiceInterface;
	private errorScanner: ErrorScanner;
	private profileManager: ProfileManager;

	constructor(aiService: AIServiceInterface, errorScanner: ErrorScanner, profileManager: ProfileManager) {
		this.aiService = aiService;
		this.errorScanner = errorScanner;
		this.profileManager = profileManager;
	}

	async analyzeRisk(planContent: string): Promise<RiskAnalysisResult> {
		// 1. 扫描错误记录（如果还没扫描过）
		let errorRecords = this.errorScanner.getErrorRecords();
		if (errorRecords.length === 0) {
			errorRecords = await this.errorScanner.scanErrorRecords();
		}

		// 2. 检查是否有用户画像，优先使用压缩数据
		const profile = this.profileManager.getProfile();
		const compressedErrors = this.profileManager.getCompressedErrors();

		const MAX_TITLE_ENTRIES = 200;
		let errorContext: string[];
		let relatedErrors: ErrorRecord[];

		if (profile && compressedErrors.length > 0) {
			// 使用压缩数据进行分析
			console.log('🔍 [调试] 开始使用压缩数据进行风险分析');
			console.log('📦 [调试] 总共压缩错误数量:', compressedErrors.length);
			console.log('📄 [调试] 所有压缩错误内容:', JSON.stringify(compressedErrors, null, 2));

			const formattedContext = this.profileManager.formatForAI(compressedErrors);
			console.log('📝 [调试] 格式化后的AI上下文:\n', formattedContext);
			console.log('📏 [调试] 压缩数据长度:', formattedContext.length, '字符');

			errorContext = [formattedContext];

			// 所有压缩错误都参与上下文，展示时也关联全部对应原始记录
			relatedErrors = errorRecords.filter(e =>
				compressedErrors.some(ce => ce.filePath === e.filePath)
			);
		} else {
			// 无压缩画像：仅提供历史错误标题作为上下文
			console.log('🔁 [调试] 未找到压缩画像，使用历史错误标题作为上下文');
			const limitedRecords = errorRecords.slice(0, MAX_TITLE_ENTRIES);
			console.log('📚 [调试] 提供的历史标题数量:', limitedRecords.length);
			const titleLines = limitedRecords.map((record, index) => {
				const parts: string[] = [`${index + 1}. 标题：${record.fileName}`];
				if (record.topic) {
					parts.push(`主题：${record.topic}`);
				}
				if (record.level) {
					parts.push(`等级：${record.level}`);
				}
				return parts.join(' | ');
			});
			if (titleLines.length > 0) {
				errorContext = [`【历史错误标题列表】\n${titleLines.join('\n')}`];
				console.log('📝 [调试] 标题上下文长度:', errorContext[0].length, '字符');
			} else {
				errorContext = [];
				console.log('⚠️ [调试] 历史错误标题为空，无法提供上下文');
			}
			relatedErrors = limitedRecords;
		}

		// 4. 调用AI进行风险分析
		const aiAnalysis = await this.aiService.analyzeRisk(planContent, errorContext);

		// 5. 解析AI返回的结果并结构化
		const risks = this.parseRisksFromAI(aiAnalysis, relatedErrors);

		return {
			risks,
			aiAnalysis,
			relatedErrors: relatedErrors.slice(0, 5),
			timestamp: new Date()
		};
	}

	private parseRisksFromAI(aiAnalysis: string, relatedErrors: ErrorRecord[]): Risk[] {
		const risks: Risk[] = [];

		// 解析高风险
		const highRiskMatches = aiAnalysis.matchAll(/🚨.*?\*\*(.+?)\*\*\s*\n\s*-\s*(.+?)(?=\n(?:关联错误|建议|🚨|⚠️|💡|✅|$))/gs);
		for (const match of highRiskMatches) {
			const content = match[0];
			const suggestionMatch = content.match(/建议[：:]\s*(.+?)(?=\n|$)/s);
			
			risks.push({
				level: 'high',
				title: match[1] || '高风险警告',
				description: match[2] || '',
				relatedError: relatedErrors[0], // 简化处理，匹配第一个相关错误
				suggestion: suggestionMatch ? suggestionMatch[1].trim() : ''
			});
		}

		// 解析中风险
		const mediumRiskMatches = aiAnalysis.matchAll(/⚠️.*?\*\*(.+?)\*\*\s*\n\s*-\s*(.+?)(?=\n(?:关联错误|建议|🚨|⚠️|💡|✅|$))/gs);
		for (const match of mediumRiskMatches) {
			const content = match[0];
			const suggestionMatch = content.match(/建议[：:]\s*(.+?)(?=\n|$)/s);
			
			risks.push({
				level: 'medium',
				title: match[1] || '中风险提示',
				description: match[2] || '',
				relatedError: relatedErrors[1] || relatedErrors[0],
				suggestion: suggestionMatch ? suggestionMatch[1].trim() : ''
			});
		}

		return risks;
	}

	async analyzeCognitiveBias(errorDescription: string): Promise<{ cognitiveBias: string, actionPlan: string }> {
		// 分析认知谬误
		const cognitiveBias = await this.aiService.analyzeCognitiveBias(errorDescription);

		// 生成行动计划
		const actionPlan = await this.aiService.generateActionPlan(errorDescription, {
			cognitiveBias
		});

		return {
			cognitiveBias,
			actionPlan
		};
	}
}

