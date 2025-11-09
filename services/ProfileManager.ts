import { ErrorRecord } from './ErrorScanner';
import { AIServiceInterface } from './AIServiceInterface';

export interface UserProfile {
	lastUpdated: number;
	totalErrors: number;
	commonPatterns: string[];
	errorCategories: { [key: string]: number };
	personalityTraits: string[];
	summary: string;
}

export interface CompressedError {
	filePath: string;
	fileName: string;
	errorType: string; // 错误类型（由AI分析得出）
	level: string;
	summary: string; // 压缩后的摘要
	keywords: string[];
}

export class ProfileManager {
	private aiService: AIServiceInterface;
	private profile: UserProfile | null = null;
	private compressedErrors: CompressedError[] = [];

	constructor(aiService: AIServiceInterface) {
		this.aiService = aiService;
	}

	setProfile(profile: UserProfile | null) {
		this.profile = profile;
	}

	setCompressedErrors(errors: CompressedError[]) {
		this.compressedErrors = errors;
	}

	getProfile(): UserProfile | null {
		return this.profile;
	}

	getCompressedErrors(): CompressedError[] {
		return this.compressedErrors;
	}

	/**
	 * 分析错误记录，生成用户画像
	 */
	async analyzeUserProfile(errorRecords: ErrorRecord[]): Promise<UserProfile> {
		if (errorRecords.length === 0) {
			return {
				lastUpdated: Date.now(),
				totalErrors: 0,
				commonPatterns: [],
				errorCategories: {},
				personalityTraits: [],
				summary: '暂无错误记录'
			};
		}

		// 统计错误类别
		const errorCategories: { [key: string]: number } = {};
		const allKeywords: string[] = [];
		const levels: { [key: string]: number } = {};

		for (const error of errorRecords) {
			// 统计关键词
			allKeywords.push(...error.keywords);
			
			// 统计等级
			if (error.level) {
				levels[error.level] = (levels[error.level] || 0) + 1;
			}

			// 统计主题
			if (error.topic) {
				const topics = error.topic.split(/[,，、]/);
				for (const topic of topics) {
					const t = topic.trim();
					if (t) {
						errorCategories[t] = (errorCategories[t] || 0) + 1;
					}
				}
			}
		}

		// 找出常见模式（高频关键词）
		const keywordCount: { [key: string]: number } = {};
		for (const kw of allKeywords) {
			keywordCount[kw] = (keywordCount[kw] || 0) + 1;
		}
		const commonPatterns = Object.entries(keywordCount)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 10)
			.map(([kw]) => kw);

		// 调用AI生成用户画像和总结
		const aiSummary = await this.generateProfileSummary(
			errorRecords,
			commonPatterns,
			errorCategories
		);

		const profile: UserProfile = {
			lastUpdated: Date.now(),
			totalErrors: errorRecords.length,
			commonPatterns,
			errorCategories,
			personalityTraits: aiSummary.traits,
			summary: aiSummary.summary
		};

		this.profile = profile;
		return profile;
	}

	/**
	 * 使用AI生成用户画像摘要
	 */
	private async generateProfileSummary(
		errorRecords: ErrorRecord[],
		commonPatterns: string[],
		errorCategories: { [key: string]: number }
	): Promise<{ summary: string; traits: string[] }> {
		// 准备错误样本（最多取5个有代表性的错误）
		const sampleErrors = errorRecords
			.filter(e => e.topic || e.solution)
			.slice(0, 5)
			.map(e => `- ${e.fileName}: ${e.topic || ''} (${e.level || '未知'})`);

		const prompt = `请基于以下用户的错误记录数据，生成用户画像和总结。

## 数据统计
- 总错误数：${errorRecords.length}
- 常见模式：${commonPatterns.join('、')}
- 错误类别分布：${Object.entries(errorCategories).map(([k, v]) => `${k}(${v}次)`).join('、')}

## 错误样本
${sampleErrors.join('\n')}

## 要求
请分析用户的行为模式和性格特点，输出格式如下：

**用户画像总结**（一段话，100字以内）：
[在这里写总结]

**性格特点**（3-5个关键词，用逗号分隔）：
[在这里写特点]`;

		try {
			const response = await this.aiService.chat([
				{ role: 'system', content: '你是一个专业的心理分析师，擅长从错误模式中分析人的行为特点。' },
				{ role: 'user', content: prompt }
			]);

			// 解析返回结果
			const summaryMatch = response.match(/\*\*用户画像总结\*\*[^:]*[:：]\s*([^\n]+)/);
			const traitsMatch = response.match(/\*\*性格特点\*\*[^:]*[:：]\s*([^\n]+)/);

			const summary = summaryMatch ? summaryMatch[1].trim() : '用户正在积累自我认知，持续改进中。';
			const traitsText = traitsMatch ? traitsMatch[1].trim() : '自省、成长';
			const traits = traitsText.split(/[,，、]/).map(t => t.trim()).filter(t => t);

			return { summary, traits };
		} catch (error) {
			console.error('生成用户画像失败:', error);
			return {
				summary: `用户共记录了${errorRecords.length}个错误，主要涉及${commonPatterns.slice(0, 3).join('、')}等方面。`,
				traits: ['自我反思', '追求进步']
			};
		}
	}

	/**
	 * 压缩错误记录（使用AI全量压缩）
	 */
	async compressErrors(errorRecords: ErrorRecord[]): Promise<CompressedError[]> {
		console.log('🗜️ [调试] 开始压缩错误记录（AI全量压缩模式）');
		console.log('📊 [调试] 原始错误记录数量:', errorRecords.length);
		
		if (errorRecords.length === 0) {
			console.log('⚠️ [调试] 错误记录为空，跳过压缩');
			return [];
		}

		try {
			// 调用AI进行全量压缩
			const aiResponse = await this.aiService.compressAllErrors(errorRecords);
			console.log('📥 [调试] AI返回的原始数据:', aiResponse);
			
			// 解析AI返回的JSON
			const compressed = this.parseCompressedResponse(aiResponse);
			
			this.compressedErrors = compressed;
			console.log('✅ [调试] AI压缩完成，压缩后数量:', compressed.length);
			console.log('📦 [调试] 压缩数据示例 (前3条):', JSON.stringify(compressed.slice(0, 3), null, 2));
			
			// 统计压缩率
			const originalSize = errorRecords.reduce((sum, e) => sum + e.content.length, 0);
			const compressedSize = compressed.reduce((sum, e) => sum + e.summary.length, 0);
			const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(2);
			console.log('📉 [调试] 压缩率:', compressionRatio + '%', 
				`(原始: ${originalSize}字符 -> 压缩: ${compressedSize}字符)`);
			
			// 统计错误类型分布
			const errorTypeStats = this.getErrorTypeStatistics(compressed);
			console.log('📊 [调试] 错误类型分布:', errorTypeStats);
			
			return compressed;
		} catch (error) {
			console.error('❌ [调试] AI压缩失败，回退到简单压缩模式:', error);
			// 如果AI压缩失败，回退到简单压缩
			return this.compressErrorsSimple(errorRecords);
		}
	}

	/**
	 * 增量压缩：基于已有的压缩数据，压缩新增的错误记录
	 */
	async compressErrorsIncremental(newErrorRecords: ErrorRecord[]): Promise<CompressedError[]> {
		console.log('🔄 [调试] 开始增量压缩错误记录');
		console.log('📦 [调试] 历史压缩数据数量:', this.compressedErrors.length);
		console.log('🆕 [调试] 新错误记录数量:', newErrorRecords.length);
		
		if (newErrorRecords.length === 0) {
			console.log('⚠️ [调试] 没有新错误记录，跳过压缩');
			return this.compressedErrors;
		}

		try {
			// 调用AI进行增量压缩
			const aiResponse = await this.aiService.compressIncrementalErrors(
				this.compressedErrors,
				newErrorRecords
			);
			console.log('📥 [调试] AI返回的增量压缩数据:', aiResponse);
			
			// 解析AI返回的JSON
			const newCompressed = this.parseCompressedResponse(aiResponse);
			
			// 合并新旧数据
			this.compressedErrors = [...this.compressedErrors, ...newCompressed];
			console.log('✅ [调试] 增量压缩完成，总数量:', this.compressedErrors.length);
			console.log('📦 [调试] 新压缩数据示例:', JSON.stringify(newCompressed.slice(0, 3), null, 2));
			
			// 统计错误类型分布
			const errorTypeStats = this.getErrorTypeStatistics(this.compressedErrors);
			console.log('📊 [调试] 更新后的错误类型分布:', errorTypeStats);
			
			return this.compressedErrors;
		} catch (error) {
			console.error('❌ [调试] 增量压缩失败，回退到简单压缩模式:', error);
			// 如果AI压缩失败，回退到简单压缩
			const newCompressed = this.compressErrorsSimple(newErrorRecords);
			this.compressedErrors = [...this.compressedErrors, ...newCompressed];
			return this.compressedErrors;
		}
	}

	/**
	 * 简单压缩（不使用AI，作为备用方案）
	 */
	private compressErrorsSimple(errorRecords: ErrorRecord[]): CompressedError[] {
		console.log('📝 [调试] 使用简单压缩模式');
		const compressed: CompressedError[] = [];

		for (const error of errorRecords) {
			// 提取关键信息作为摘要
			let summary = `标题：${error.fileName}。`;
			
			if (error.topic) {
				summary += `主题：${error.topic}。`;
			}
			
			if (error.solution) {
				summary += `方案：${error.solution}。`;
			} else {
				// 如果没有solution，从内容中提取前200字符
				const content = error.content
					.replace(/^#.*$/gm, '')
					.replace(/topic::.*/g, '')
					.replace(/level::.*/g, '')
					.replace(/solution::.*/g, '')
					.trim();
				summary += content.substring(0, 200);
			}

			// 简单推断错误类型
			const errorType = this.inferErrorType(error);

			const keywordSet = new Set(error.keywords);
			const titleWords = error.fileName.split(/[，。、\s_-]+/).map(w => w.trim().toLowerCase()).filter(w => w.length > 0);
			for (const word of titleWords) {
				keywordSet.add(word);
			}

			compressed.push({
				filePath: error.filePath,
				fileName: error.fileName,
				errorType: errorType,
				level: error.level || '中',
				summary: summary.trim(),
				keywords: Array.from(keywordSet)
			});
		}

		return compressed;
	}

	/**
	 * 简单推断错误类型（基于关键词）
	 */
	private inferErrorType(error: ErrorRecord): string {
		const content = (error.topic + ' ' + error.content).toLowerCase();
		
		if (content.includes('拖延') || content.includes('deadline')) {
			return '拖延症';
		} else if (content.includes('情绪') || content.includes('焦虑') || content.includes('压力')) {
			return '情绪管理';
		} else if (content.includes('规划') || content.includes('计划') || content.includes('时间')) {
			return '时间管理';
		} else if (content.includes('沟通') || content.includes('交流')) {
			return '沟通问题';
		} else if (content.includes('专注') || content.includes('走神')) {
			return '注意力管理';
		} else {
			return '其他';
		}
	}

	/**
	 * 解析AI返回的压缩数据
	 */
	private parseCompressedResponse(aiResponse: string): CompressedError[] {
		try {
			const jsonStr = this.extractAndSanitizeJson(aiResponse);
			const parsed = JSON.parse(jsonStr);
			
			// 验证数据格式
			if (!Array.isArray(parsed)) {
				throw new Error('AI返回的不是数组格式');
			}
			
			return parsed.map((item: any) => ({
				filePath: item.filePath || '',
				fileName: item.fileName || '',
				errorType: item.errorType || '未分类',
				level: item.level || '中',
				summary: item.summary || '',
				keywords: Array.isArray(item.keywords) ? item.keywords : []
			}));
		} catch (error) {
			console.error('❌ [调试] 解析AI返回数据失败:', error);
			console.error('原始数据:', aiResponse);
			throw new Error('解析AI返回的压缩数据失败: ' + error.message);
		}
	}

	private extractAndSanitizeJson(aiResponse: string): string {
		let jsonStr = aiResponse.trim();

		const codeBlockMatch = jsonStr.match(/```json\s*([\s\S]*?)\s*```/i);
		if (codeBlockMatch) {
			jsonStr = codeBlockMatch[1];
		}

		const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
		if (arrayMatch) {
			jsonStr = arrayMatch[0];
		}

		jsonStr = jsonStr
			.replace(/[“”]/g, '"')
			.replace(/[‘’]/g, "'")
			.replace(/(\{|,)\s*'([^']+)'\s*:/g, '$1"$2":')
			.replace(/,\s*(\}|\])/g, '$1')
			.trim();

		return jsonStr;
	}

	/**
	 * 统计错误类型分布
	 */
	private getErrorTypeStatistics(compressed: CompressedError[]): { [key: string]: number } {
		const stats: { [key: string]: number } = {};
		for (const item of compressed) {
			stats[item.errorType] = (stats[item.errorType] || 0) + 1;
		}
		return stats;
	}

	/**
	 * 根据关键词搜索压缩的错误记录
	 */
	searchCompressedErrors(planContent: string): CompressedError[] {
		console.log('🔎 [调试] 开始搜索压缩错误');
		console.log('📄 [调试] 计划内容长度:', planContent.length, '字符');
		console.log('📝 [调试] 计划内容预览:', planContent.substring(0, 100) + '...');
		
		const planLower = planContent.toLowerCase();
		const matches: { error: CompressedError; score: number }[] = [];

		for (const error of this.compressedErrors) {
			let score = 0;

			// 检查关键词匹配
			for (const keyword of error.keywords) {
				if (planLower.includes(keyword)) {
					score += 2;
				}
			}

			// 检查文件名匹配
			const fileNameWords = error.fileName.split(/[，。、\s]+/);
			for (const word of fileNameWords) {
				if (word.length > 1 && planLower.includes(word.toLowerCase())) {
					score += 1;
				}
			}

			if (score > 0) {
				matches.push({ error, score });
			}
		}

		// 按分数排序，返回前10个
		matches.sort((a, b) => b.score - a.score);
		console.log('🎯 [调试] 搜索完成，匹配结果数量:', matches.length);
		console.log('🏆 [调试] Top 10 匹配结果（含分数）:', 
			matches.slice(0, 10).map(m => ({ 
				fileName: m.error.fileName, 
				score: m.score,
				keywords: m.error.keywords.join(', ')
			}))
		);
		return matches.slice(0, 10).map(m => m.error);
	}

	/**
	 * 格式化用户画像和压缩的错误记录，用于AI分析
	 */
	formatForAI(matchedErrors: CompressedError[]): string {
		let formatted = '';

		// 添加用户画像
		if (this.profile) {
			formatted += `【用户画像】\n`;
			formatted += `${this.profile.summary}\n`;
			formatted += `常见问题：${this.profile.commonPatterns.slice(0, 5).join('、')}\n`;
			formatted += `性格特点：${this.profile.personalityTraits.join('、')}\n\n`;
		}

		// 添加相关错误记录（按错误类型分组）
		formatted += `【相关历史错误】\n`;
		
		// 按错误类型分组
		const errorsByType: { [key: string]: CompressedError[] } = {};
		for (const error of matchedErrors) {
			const type = error.errorType || '其他';
			if (!errorsByType[type]) {
				errorsByType[type] = [];
			}
			errorsByType[type].push(error);
		}
		
		// 输出分组后的错误
		for (const [type, errors] of Object.entries(errorsByType)) {
			formatted += `\n## ${type}\n`;
			for (const error of errors) {
				formatted += `- **标题：${error.fileName}**（等级：${error.level || '中'}）\n  摘要：${error.summary}\n`;
			}
		}

		return formatted;
	}
}

