import { AIServiceInterface, AIMessage } from './AIServiceInterface';

/**
 * AI服务基类
 * 提供所有业务方法的默认实现，子类只需实现 chat 方法即可
 */
export abstract class BaseAIService implements AIServiceInterface {
	/**
	 * 基础对话方法 - 必须由子类实现
	 */
	abstract chat(messages: AIMessage[], model?: string): Promise<string>;

	/**
	 * 更新配置 - 必须由子类实现
	 */
	abstract updateConfig(apiKey: string, endpoint: string, model?: string): void;

	/**
	 * 对于需要更大上下文窗口的任务，子类可以覆盖此方法提供专用模型
	 */
	protected getCompressionModel(mode: 'full' | 'incremental'): string | undefined {
		return undefined;
	}

	/**
	 * 在增量压缩时为模型提供历史样本，子类可覆盖以调整采样策略
	 */
	protected getHistoricalSample<T>(historicalCompressed: T[]): T[] {
		return historicalCompressed.slice(0, 5);
	}

	/**
	 * 风险分析
	 */
	async analyzeRisk(planContent: string, historicalErrors: string[]): Promise<string> {
		const systemPrompt = `你是一个专业的个人成长顾问和风险分析专家。你的任务是基于用户的历史错误记录，分析用户新制定的计划中可能存在的风险。

分析要求：
1. 仔细比对计划内容和历史错误记录
2. 识别可能重复的错误模式
3. 提供具体的风险警告和改进建议
4. 按风险等级（高、中、低）分类
5. 给出可执行的行动建议

输出格式要求：
使用以下格式输出（使用emoji图标）：

🚨 **高风险警告**
- [具体风险描述]
  关联错误：[历史错误]
  建议：[具体建议]

⚠️ **中风险提示**  
- [具体风险描述]
  关联错误：[历史错误]
  建议：[具体建议]

💡 **改进建议**
- [一般性建议]

✅ **积极方面**
- [值得肯定的地方]`;

		const userPrompt = `
## 历史错误记录：
${historicalErrors.join('\n\n---\n\n')}

## 当前规划内容：
${planContent}

请分析此规划中可能存在的风险和问题。`;

		const messages: AIMessage[] = [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: userPrompt }
		];

		const compressionModel = this.getCompressionModel('full');
		return await this.chat(messages, compressionModel);
	}


	/**
	 * 认知偏误分析
	 */
	async analyzeCognitiveBias(errorDescription: string): Promise<string> {
		const systemPrompt = `你是一个认知心理学专家，精通各种认知偏差和思维谬误。

常见的认知谬误包括：
- 确认偏误：只关注支持自己观点的信息
- 可得性启发：被容易想到的信息影响判断
- 锚定效应：过度依赖第一印象
- 规划谬误：低估完成任务所需时间
- 损失厌恶：害怕损失胜过追求收益
- 沉没成本谬误：因为已投入而继续错误决策
- 过度自信：高估自己的能力
- 当下偏好：偏好即时满足而非长期利益

请分析用户的错误中涉及哪些认知谬误，并给出具体的解释和应对方法。`;

		const userPrompt = `
错误描述：${errorDescription}

请识别这个错误中涉及的认知谬误，并提供应对策略。`;

		const messages: AIMessage[] = [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: userPrompt }
		];

		return await this.chat(messages);
	}

	/**
	 * 生成行动计划
	 */
	async generateActionPlan(errorDescription: string, analysis: any): Promise<string> {
		const systemPrompt = `你是一个行动规划专家。基于错误分析，制定具体可执行的行动计划。

要求：
1. 行动计划要具体、可衡量、可执行
2. 使用 SMART 原则（具体、可衡量、可达成、相关性、时限性）
3. 包括预防措施和应对策略
4. 提供检查清单或提醒机制`;

		const userPrompt = `
错误描述：${errorDescription}

基于以上分析，请制定具体的行动计划，帮助用户避免重复犯错。`;

		const messages: AIMessage[] = [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: userPrompt }
		];

		return await this.chat(messages);
	}

	/**
	 * 使用自定义提示词生成行动计划
	 */
	async generateActionPlanWithCustomPrompt(errorDescription: string, analysis: any, customPrompt: string): Promise<string> {
		const systemPrompt = `你是一个行动规划专家。请根据用户的要求，制定具体可执行的行动计划。`;

		const messages: AIMessage[] = [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: customPrompt }
		];

		return await this.chat(messages);
	}

	/**
	 * 全量压缩：分析所有错误记录，生成压缩摘要
	 */
	async compressAllErrors(errorRecords: any[]): Promise<string> {
		console.log('🤖 [调试] 调用大模型进行全量压缩，错误数量:', errorRecords.length);
		
		const systemPrompt = `你是一个专业的数据分析和信息提取专家。你的任务是分析用户的错误记录，对每个错误进行分类和摘要提取。

## 任务要求
1. 为每个错误记录提取核心信息，尤其要突出原始标题（它描述了错误发生的场景）
2. 分析错误类型（如：时间管理、情绪控制、工作习惯、决策失误等）
3. 生成简洁的摘要（50-100字），摘要必须以“标题：原始标题。核心事件...”起头，并在摘要中自然复现标题中的关键短语
4. 保留关键信息：主题、等级、解决方案，必要时摘取关键原文句子
5. 关键词字段必须覆盖标题里的高频词或能代表标题含义的词汇

## 输出格式（JSON数组）
请严格按照以下JSON格式输出，每个错误一个对象：

\`\`\`json
[
  {
    "filePath": "原文件路径",
    "fileName": "文件名",
    "errorType": "错误类型（如：拖延症、情绪管理、工作规划等）",
    "level": "等级（高/中/低）",
    "summary": "核心摘要（50-100字，需以“标题：...”开头，包含问题本质和解决要点）",
    "keywords": ["关键词1", "关键词2", "关键词3（至少包含标题的核心词）"]
  }
]
\`\`\`

注意：
- 摘要要简洁但信息完整
- 关键词要能代表核心问题
- 错误类型要统一规范（便于后续分类）`;

		// 准备错误数据
		const errorsData = errorRecords.map(e => ({
			filePath: e.filePath,
			fileName: e.fileName,
			title: e.fileName,
			topic: e.topic || '',
			level: e.level || '中',
			solution: e.solution || '',
			content: e.content.substring(0, 500) // 限制长度，避免token超限
		}));

		const userPrompt = `请分析并压缩以下 ${errorRecords.length} 条错误记录。注意：标题是识别错误场景的最重要线索，必须在摘要和关键词中得到充分体现。

${JSON.stringify(errorsData, null, 2)}

请按照要求输出JSON格式的压缩结果。请严格只返回纯粹的 JSON 数组，不要包含任何额外文字、解释、代码块标记或注释，属性名与字符串必须使用英文双引号。`;

		const messages: AIMessage[] = [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: userPrompt }
		];

		try {
			const response = await this.chat(messages);
			console.log('✅ [调试] 大模型压缩完成，返回长度:', response.length);
			return response;
		} catch (error) {
			console.error('❌ [调试] 大模型压缩失败:', error);
			throw error;
		}
	}

	/**
	 * 增量压缩：基于历史压缩数据，压缩新增的错误记录
	 */
	async compressIncrementalErrors(historicalCompressed: any[], newErrorRecords: any[]): Promise<string> {
		console.log('🤖 [调试] 调用大模型进行增量压缩');
		console.log('📦 [调试] 历史压缩数据数量:', historicalCompressed.length);
		console.log('🆕 [调试] 新错误记录数量:', newErrorRecords.length);
		
		const systemPrompt = `你是一个专业的数据分析和信息提取专家。你的任务是基于已有的错误分类体系，对新的错误记录进行压缩和分类。

## 任务要求
1. 参考历史压缩数据中的错误类型分类
2. 为新错误记录生成与历史数据风格一致的摘要，摘要必须以“标题：原始标题。核心事件...”起头，并在摘要中突出标题里的关键信息
3. 保持关键词提取的一致性，关键词中至少包含标题的高频词或能代表标题含义的词汇
4. 输出格式与历史数据保持一致

## 输出格式（JSON数组）
请严格按照以下JSON格式输出：

\`\`\`json
[
  {
    "filePath": "原文件路径",
    "fileName": "文件名",
    "errorType": "错误类型（参考历史分类）",
    "level": "等级（高/中/低）",
    "summary": "核心摘要（50-100字，需以“标题：...”开头）",
    "keywords": ["关键词1", "关键词2", "关键词3（至少包含标题核心词）"]
  }
]
\`\`\``;

		// 准备历史压缩数据示例（取前5条作为参考）
		const historicalSample = this.getHistoricalSample(historicalCompressed);

		// 准备新错误数据
		const newErrorsData = newErrorRecords.map(e => ({
			filePath: e.filePath,
			fileName: e.fileName,
			title: e.fileName,
			topic: e.topic || '',
			level: e.level || '中',
			solution: e.solution || '',
			content: e.content.substring(0, 500)
		}));

		const userPrompt = `
## 历史压缩数据示例（供参考分类风格）：
${JSON.stringify(historicalSample, null, 2)}

## 待压缩的新错误记录：
${JSON.stringify(newErrorsData, null, 2)}

请务必重视每条记录的标题，在摘要和关键词中充分呈现标题里的关键短语，并参考历史数据的分类风格，对新错误记录进行压缩，输出JSON格式结果。注意，你仅仅对新的错误记录进行压缩，不要返回多余的内容。请严格只返回纯粹的 JSON 数组，不要包含任何额外文字、解释、代码块标记或注释，属性名与字符串必须使用英文双引号。`;

		const messages: AIMessage[] = [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: userPrompt }
		];

		try {
			const compressionModel = this.getCompressionModel('incremental');
			const response = await this.chat(messages, compressionModel);
			console.log('✅ [调试] 增量压缩完成，返回长度:', response.length);
			return response;
		} catch (error) {
			console.error('❌ [调试] 增量压缩失败:', error);
			throw error;
		}
	}
}

