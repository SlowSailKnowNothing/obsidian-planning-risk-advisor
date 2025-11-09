import { ItemView, WorkspaceLeaf, Notice } from 'obsidian';
import type PlanningRiskAdvisorPlugin from '../main';
import { RiskAnalysisResult } from '../services/RiskAnalyzer';

export const VIEW_TYPE_RISK_ANALYSIS = 'risk-analysis-view';

export class RiskAnalysisView extends ItemView {
	plugin: PlanningRiskAdvisorPlugin;
	private currentResult: RiskAnalysisResult | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: PlanningRiskAdvisorPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_RISK_ANALYSIS;
	}

	getDisplayText(): string {
		return '规划风险分析';
	}

	getIcon(): string {
		return 'alert-triangle';
	}

	async onOpen() {
		const container = this.containerEl.children[1];
		if (!(container instanceof HTMLElement)) {
			console.warn('RiskAnalysisView: container element missing');
			return;
		}
		container.empty();
		container.addClass('risk-analysis-view');

		this.renderWelcome(container);
	}

	renderWelcome(container: HTMLElement) {
		container.empty();

		const welcome = container.createDiv({ cls: 'risk-welcome' });
		
		welcome.createEl('h2', { text: '🎯 规划风险分析' });
		welcome.createEl('p', { text: '基于您的历史错误记录，智能分析规划中的潜在风险' });

		const instructions = welcome.createDiv({ cls: 'risk-instructions' });
		instructions.createEl('h3', { text: '使用方法：' });
		
		const list = instructions.createEl('ol');
		list.createEl('li', { text: '在编辑器中打开您的规划文档（日计划、周计划等）' });
		list.createEl('li', { text: '使用命令面板搜索"分析当前规划的风险"或点击下方按钮' });
		list.createEl('li', { text: '查看风险提示和建议' });

		const buttonContainer = welcome.createDiv({ cls: 'risk-button-container' });
		
		const analyzeBtn = buttonContainer.createEl('button', {
			text: '分析当前文档',
			cls: 'mod-cta'
		});
		analyzeBtn.addEventListener('click', async () => {
			const activeFile = this.app.workspace.getActiveFile();
			if (!activeFile) {
				new Notice('请先打开一个文档');
				return;
			}
			const content = await this.app.vault.read(activeFile);
			await this.analyzeContent(content);
		});

		const refreshBtn = buttonContainer.createEl('button', {
			text: '刷新错误库'
		});
		refreshBtn.addEventListener('click', async () => {
			new Notice('正在刷新错误记录库...');
			await this.plugin.errorScanner.scanErrorRecords();
			new Notice('错误记录库已更新');
			// 重新渲染以显示更新后的列表
			this.renderWelcome(container);
		});

		// 显示统计信息
		const stats = welcome.createDiv({ cls: 'risk-stats' });
		const errorRecords = this.plugin.errorScanner.getErrorRecords();
		const errorCount = errorRecords.length;
		
		const statsHeader = stats.createDiv({ cls: 'risk-stats-header' });
		statsHeader.createEl('span', {
			text: `📚 已加载 ${errorCount} 条历史错误记录`,
			cls: 'risk-stat-item'
		});

		// 显示错误记录列表
		if (errorCount > 0) {
			const errorListSection = welcome.createDiv({ cls: 'risk-error-list-section' });
			errorListSection.createEl('h3', { text: '📋 最近的错误记录' });

			// 按时间排序，显示最近的10条
			const recentErrors = errorRecords
				.sort((a, b) => {
					// 简单排序，优先显示有level的
					if (a.level && !b.level) return -1;
					if (!a.level && b.level) return 1;
					return 0;
				})
				.slice(0, 10);

			const errorList = errorListSection.createDiv({ cls: 'risk-error-list' });

			for (const error of recentErrors) {
				const errorItem = errorList.createDiv({ cls: 'risk-error-item' });
				
				const errorItemHeader = errorItem.createDiv({ cls: 'risk-error-item-header' });
				
				// 错误标题
				const titleSpan = errorItemHeader.createEl('span', {
					text: error.fileName,
					cls: 'risk-error-item-title'
				});
				
				// 等级标签
				if (error.level) {
					const levelBadge = errorItemHeader.createEl('span', {
						text: error.level,
						cls: `risk-level-badge risk-level-${error.level}`
					});
				}

				// 主题/关键词
				if (error.topic) {
					const topicDiv = errorItem.createDiv({
						cls: 'risk-error-item-topic'
					});
					topicDiv.createEl('span', { text: '🏷️ ' });
					topicDiv.createEl('span', { text: error.topic });
				}

				// 解决方案
				if (error.solution) {
					const solutionDiv = errorItem.createDiv({
						cls: 'risk-error-item-solution'
					});
					solutionDiv.createEl('span', { text: '💡 ' });
					solutionDiv.createEl('span', { text: error.solution });
				}

				// 点击打开文件
				errorItem.addEventListener('click', async () => {
					const file = this.app.vault.getAbstractFileByPath(error.filePath);
					if (file) {
						await this.app.workspace.getLeaf(false).openFile(file as any);
					}
				});
			}

			if (errorCount > 10) {
				const moreHint = errorListSection.createDiv({ cls: 'risk-more-hint' });
				moreHint.createEl('span', { 
					text: `还有 ${errorCount - 10} 条错误记录未显示`,
					cls: 'risk-more-text'
				});
			}
		}
	}

	async analyzeContent(content: string) {
		const containerEl = this.containerEl.children[1];
		if (!(containerEl instanceof HTMLElement)) {
			console.warn('RiskAnalysisView: container element missing when analyzing content');
			return;
		}
		const container = containerEl;
		container.empty();

		// 显示加载状态
		const loading = container.createDiv({ cls: 'risk-loading' });
		loading.createEl('div', { cls: 'spinner' });
		loading.createEl('p', { text: '正在分析您的规划，请稍候...' });

		try {
			// 执行风险分析
			const result = await this.plugin.riskAnalyzer.analyzeRisk(content);
			this.currentResult = result;

			// 渲染结果
			this.renderResult(container, result);

			new Notice('风险分析完成');
		} catch (error) {
			console.error('Risk analysis failed:', error);
			this.renderError(container, error instanceof Error ? error.message : String(error));
			new Notice('分析失败: ' + error.message);
		}
	}

	renderResult(container: HTMLElement, result: RiskAnalysisResult) {
		container.empty();

		// 标题栏
		const header = container.createDiv({ cls: 'risk-header' });
		
		const headerLeft = header.createDiv({ cls: 'risk-header-left' });
		headerLeft.createEl('h2', { text: '📊 风险分析报告' });
		
		const headerRight = header.createDiv({ cls: 'risk-header-right' });
		
		const timestamp = headerRight.createEl('div', { cls: 'risk-timestamp' });
		timestamp.createEl('span', { text: `分析时间：${result.timestamp.toLocaleString('zh-CN')}` });

		// 按钮组
		const buttonGroup = headerRight.createDiv({ cls: 'risk-header-buttons' });
		
		// 返回主页按钮
		const homeBtn = buttonGroup.createEl('button', {
			text: '← 返回主页',
			cls: 'risk-home-btn'
		});
		homeBtn.addEventListener('click', () => {
			this.renderWelcome(container);
		});

		// 重新分析按钮
		const refreshBtn = buttonGroup.createEl('button', {
			text: '重新分析',
			cls: 'risk-refresh-btn'
		});
		refreshBtn.addEventListener('click', async () => {
			const activeFile = this.app.workspace.getActiveFile();
			if (activeFile) {
				const content = await this.app.vault.read(activeFile);
				await this.analyzeContent(content);
			}
		});

		// 风险汇总
		const summary = container.createDiv({ cls: 'risk-summary' });
		const highRisks = result.risks.filter(r => r.level === 'high').length;
		const mediumRisks = result.risks.filter(r => r.level === 'medium').length;
		const lowRisks = result.risks.filter(r => r.level === 'low').length;

		if (highRisks > 0) {
			const highDiv = summary.createDiv({ cls: 'risk-summary-item risk-high' });
			highDiv.createEl('span', { text: '🚨', cls: 'risk-icon' });
			highDiv.createEl('span', { text: `${highRisks} 个高风险` });
		}
		if (mediumRisks > 0) {
			const mediumDiv = summary.createDiv({ cls: 'risk-summary-item risk-medium' });
			mediumDiv.createEl('span', { text: '⚠️', cls: 'risk-icon' });
			mediumDiv.createEl('span', { text: `${mediumRisks} 个中风险` });
		}
		if (lowRisks > 0) {
			const lowDiv = summary.createDiv({ cls: 'risk-summary-item risk-low' });
			lowDiv.createEl('span', { text: '💡', cls: 'risk-icon' });
			lowDiv.createEl('span', { text: `${lowRisks} 个低风险` });
		}

		if (result.risks.length === 0) {
			summary.createDiv({ cls: 'risk-none' }).createEl('p', {
				text: '✅ 未检测到明显风险，继续保持！'
			});
		}

		// AI详细分析
		const aiSection = container.createDiv({ cls: 'risk-ai-analysis' });
		aiSection.createEl('h3', { text: 'AI 深度分析' });
		
		const aiContent = aiSection.createDiv({ cls: 'risk-ai-content' });
		// 将AI分析结果按照markdown格式渲染
		this.renderMarkdown(aiContent, result.aiAnalysis);

		// 相关错误记录
		if (result.relatedErrors.length > 0) {
			const relatedSection = container.createDiv({ cls: 'risk-related-errors' });
			relatedSection.createEl('h3', { text: '📋 相关历史错误' });

			for (const error of result.relatedErrors) {
				const errorCard = relatedSection.createDiv({ cls: 'risk-error-card' });
				
				const errorHeader = errorCard.createDiv({ cls: 'risk-error-header' });
				errorHeader.createEl('span', {
					text: error.fileName,
					cls: 'risk-error-title'
				});

				if (error.level) {
					const levelBadge = errorHeader.createEl('span', {
						text: error.level,
						cls: `risk-level-badge risk-level-${error.level}`
					});
				}

				if (error.topic) {
					errorCard.createEl('div', {
						text: `主题：${error.topic}`,
						cls: 'risk-error-topic'
					});
				}

				if (error.solution) {
					errorCard.createEl('div', {
						text: `💡 ${error.solution}`,
						cls: 'risk-error-solution'
					});
				}

				// 链接到原文件
				const linkBtn = errorCard.createEl('a', {
					text: '查看详情 →',
					cls: 'risk-error-link'
				});
				linkBtn.addEventListener('click', async (e) => {
					e.preventDefault();
					const file = this.app.vault.getAbstractFileByPath(error.filePath);
					if (file) {
						await this.app.workspace.getLeaf(false).openFile(file as any);
					}
				});
			}
		}
	}

	renderMarkdown(container: HTMLElement, markdown: string) {
		// 简单的markdown渲染
		const lines = markdown.split('\n');
		let currentList: HTMLElement | null = null;

		for (const line of lines) {
			if (line.trim().length === 0) {
				currentList = null;
				continue;
			}

			// 标题
			if (line.startsWith('##')) {
				currentList = null;
				container.createEl('h3', { text: line.replace(/^#+\s*/, '') });
			} else if (line.startsWith('#')) {
				currentList = null;
				container.createEl('h2', { text: line.replace(/^#+\s*/, '') });
			}
			// 列表项
			else if (line.trim().startsWith('-')) {
				if (!currentList) {
					currentList = container.createEl('ul', { cls: 'risk-list' });
				}
				const li = currentList.createEl('li');
				li.innerHTML = this.parseInlineFormatting(line.replace(/^\s*-\s*/, ''));
			}
			// 普通段落
			else {
				currentList = null;
				const p = container.createEl('p');
				p.innerHTML = this.parseInlineFormatting(line);
			}
		}
	}

	parseInlineFormatting(text: string): string {
		// 粗体
		text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
		// 斜体
		text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
		// 内联代码
		text = text.replace(/`(.+?)`/g, '<code>$1</code>');
		return text;
	}

	renderError(container: HTMLElement, errorMessage: string) {
		container.empty();

		const errorDiv = container.createDiv({ cls: 'risk-error' });
		errorDiv.createEl('h2', { text: '❌ 分析失败' });
		errorDiv.createEl('p', { text: errorMessage });

		const suggestions = errorDiv.createDiv({ cls: 'risk-error-suggestions' });
		suggestions.createEl('h3', { text: '可能的原因：' });
		const list = suggestions.createEl('ul');
		list.createEl('li', { text: '请检查 Kimi API Key 是否正确配置' });
		list.createEl('li', { text: '请检查网络连接是否正常' });
		list.createEl('li', { text: '请确认错误记录文件夹路径是否正确' });

		const buttonGroup = errorDiv.createDiv({ cls: 'risk-error-buttons' });
		
		const settingsBtn = buttonGroup.createEl('button', {
			text: '打开设置',
			cls: 'mod-cta'
		});
		settingsBtn.addEventListener('click', () => {
			// @ts-ignore
			this.app.setting.open();
			// @ts-ignore
			this.app.setting.openTabById('planning-risk-advisor');
		});

		const homeBtn = buttonGroup.createEl('button', {
			text: '返回主页'
		});
		homeBtn.addEventListener('click', () => {
			this.renderWelcome(container);
		});
	}

	async onClose() {
		// 清理资源
	}
}

