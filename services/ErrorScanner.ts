import { App, TFile, TFolder } from 'obsidian';

export interface ErrorRecord {
	filePath: string;
	fileName: string;
	topic: string;
	level: string;
	repeat: string;
	type: string;
	solution: string;
	content: string;
	keywords: string[];
}

export class ErrorScanner {
	private app: App;
	private errorRecordsPath: string;
	private errorRecords: ErrorRecord[];

	constructor(app: App, errorRecordsPath: string) {
		this.app = app;
		this.errorRecordsPath = errorRecordsPath;
		this.errorRecords = [];
	}

	updatePath(path: string) {
		this.errorRecordsPath = path;
	}

	async scanErrorRecords(): Promise<ErrorRecord[]> {
		this.errorRecords = [];
		
		const folder = this.app.vault.getAbstractFileByPath(this.errorRecordsPath);
		
		if (!folder || !(folder instanceof TFolder)) {
			console.error('错误记录文件夹不存在:', this.errorRecordsPath);
			return [];
		}

		const files = folder.children.filter(file => file instanceof TFile && file.extension === 'md') as TFile[];
		
		// 按文件修改时间降序排序（最新的在前）
		files.sort((a, b) => {
			const aTime = (a as TFile).stat.mtime;
			const bTime = (b as TFile).stat.mtime;
			return bTime - aTime; // 降序：最新的在前
		});

		for (const file of files) {
			const record = await this.parseErrorRecord(file);
			if (record) {
				this.errorRecords.push(record);
			}
		}

		console.log(`扫描到 ${this.errorRecords.length} 条错误记录（按修改时间降序）`);
		return this.errorRecords;
	}

	async parseErrorRecord(file: TFile): Promise<ErrorRecord | null> {
		try {
			const content = await this.app.vault.read(file);
			
			// 解析元数据字段
			const topic = this.extractField(content, 'topic');
			const level = this.extractField(content, 'level');
			const repeat = this.extractField(content, 'repeat');
			const type = this.extractField(content, 'type');
			const solution = this.extractField(content, 'solution');
			
			// 提取关键词
			const keywords = this.extractKeywords(content, topic);

			return {
				filePath: file.path,
				fileName: file.basename,
				topic,
				level,
				repeat,
				type,
				solution,
				content,
				keywords
			};
		} catch (error) {
			console.error('解析错误记录失败:', file.path, error);
			return null;
		}
	}

	private extractField(content: string, fieldName: string): string {
		const regex = new RegExp(`${fieldName}::\\s*(.+)`, 'i');
		const match = content.match(regex);
		return match ? match[1].trim() : '';
	}

	private extractKeywords(content: string, topic: string): string[] {
		const keywords = new Set<string>();
		
		// 添加topic作为关键词
		if (topic) {
			keywords.add(topic.toLowerCase());
		}

		// 提取标题中的关键词
		const titleMatch = content.match(/^#\s*(.+)$/m);
		if (titleMatch) {
			const title = titleMatch[1].replace(/不贰过/g, '').trim();
			if (title) {
				keywords.add(title.toLowerCase());
			}
		}

		// 提取标签
		const tagMatches = content.matchAll(/#([\u4e00-\u9fa5a-zA-Z0-9_]+)/g);
		for (const match of tagMatches) {
			const tag = match[1].toLowerCase();
			if (!['不贰过', '错误记录', '反省类笔记'].includes(match[1])) {
				keywords.add(tag);
			}
		}

		// 提取关键短语
		const keyPhrases = [
			'拖延', '走神', 'PPT', '睡眠', '知乎', '专注', '信息流',
			'检查', '证件', '代码', '交流', '规划', '时间管理',
			'情绪', '焦虑', '压力', '效率', '习惯'
		];

		for (const phrase of keyPhrases) {
			if (content.includes(phrase)) {
				keywords.add(phrase.toLowerCase());
			}
		}

		return Array.from(keywords);
	}

	getErrorRecords(): ErrorRecord[] {
		return this.errorRecords;
	}

	searchByKeywords(planContent: string): ErrorRecord[] {
		const planLower = planContent.toLowerCase();
		const matches: { record: ErrorRecord; score: number }[] = [];

		for (const record of this.errorRecords) {
			let score = 0;

			// 检查关键词匹配
			for (const keyword of record.keywords) {
				if (planLower.includes(keyword)) {
					score += 2;
				}
			}

			// 检查topic匹配
			if (record.topic && planLower.includes(record.topic.toLowerCase())) {
				score += 3;
			}

			// 检查文件名匹配
			const fileNameWords = record.fileName.split(/[，。、\s]+/);
			for (const word of fileNameWords) {
				if (word.length > 1 && planLower.includes(word.toLowerCase())) {
					score += 1;
				}
			}

			if (score > 0) {
				matches.push({ record, score });
			}
		}

		// 按分数排序
		matches.sort((a, b) => b.score - a.score);
		
		return matches.map(m => m.record);
	}

	formatErrorRecordForAI(record: ErrorRecord): string {
		let formatted = `【错误记录】${record.fileName}\n`;
		if (record.topic) formatted += `主题：${record.topic}\n`;
		if (record.level) formatted += `等级：${record.level}\n`;
		if (record.solution) formatted += `解决方案：${record.solution}\n`;
		formatted += `\n内容摘要：\n${this.extractSummary(record.content)}\n`;
		return formatted;
	}

	private extractSummary(content: string): string {
		// 提取事件描述部分
		const descMatch = content.match(/事件描述[：:]([\s\S]*?)(?=##|$)/);
		if (descMatch) {
			return descMatch[1].trim().substring(0, 300);
		}
		
		// 如果没有事件描述，返回前300字符
		const cleaned = content
			.replace(/^#.*$/gm, '')
			.replace(/topic::.*/g, '')
			.replace(/level::.*/g, '')
			.replace(/repeat::.*/g, '')
			.replace(/type::.*/g, '')
			.replace(/solution::.*/g, '')
			.trim();
		
		return cleaned.substring(0, 300);
	}
}

