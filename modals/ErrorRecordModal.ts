import { App, Modal, Setting, Notice } from 'obsidian';
import type PlanningRiskAdvisorPlugin from '../main';

export class ErrorRecordModal extends Modal {
	plugin: PlanningRiskAdvisorPlugin;
	onSubmit: (result: any) => void;
	
	private data: {
		title: string;
		topic: string;
		level: string;
		description: string;
		fiveWhys: string[];
		cognitiveBias: string;
		aiInsights: string;
		solution: string;
		actionPlan: string;
	};

	private step: number = 1;
	private maxSteps: number = 5;
	private showCustomPrompt: boolean = false;
	private customPrompt: string = '';

	constructor(app: App, plugin: PlanningRiskAdvisorPlugin, onSubmit: (result: any) => void) {
		super(app);
		this.plugin = plugin;
		this.onSubmit = onSubmit;
		this.data = {
			title: '',
			topic: '',
			level: '中',
			description: '',
			fiveWhys: [],
			cognitiveBias: '',
			aiInsights: '',
			solution: '',
			actionPlan: ''
		};
	}

	onOpen() {
		this.renderStep();
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}

	renderStep() {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.addClass('error-record-modal');

		// 进度指示器
		const progress = contentEl.createDiv({ cls: 'modal-progress' });
		for (let i = 1; i <= this.maxSteps; i++) {
			const dot = progress.createDiv({
				cls: `progress-dot ${i === this.step ? 'active' : ''} ${i < this.step ? 'completed' : ''}`
			});
		}

		// 标题
		contentEl.createEl('h2', { text: this.getStepTitle() });

		// 根据步骤渲染不同内容
		switch (this.step) {
			case 1:
				this.renderBasicInfo(contentEl);
				break;
			case 2:
				this.renderDescription(contentEl);
				break;
			case 3:
				this.renderFiveWhys(contentEl);
				break;
			case 4:
				this.renderCognitiveBias(contentEl);
				break;
			case 5:
				this.renderActionPlan(contentEl);
				break;
		}

		// 按钮组
		const buttonGroup = contentEl.createDiv({ cls: 'modal-button-group' });

		if (this.step > 1) {
			const prevBtn = buttonGroup.createEl('button', { text: '上一步' });
			prevBtn.addEventListener('click', () => {
				this.step--;
				this.renderStep();
			});
		}

		if (this.step < this.maxSteps) {
			const nextBtn = buttonGroup.createEl('button', {
				text: '下一步',
				cls: 'mod-cta'
			});
			nextBtn.addEventListener('click', () => {
				if (this.validateCurrentStep()) {
					this.step++;
					this.renderStep();
				}
			});
		} else {
			const submitBtn = buttonGroup.createEl('button', {
				text: '创建错误记录',
				cls: 'mod-cta'
			});
			submitBtn.addEventListener('click', () => {
				if (this.validateCurrentStep()) {
					this.onSubmit(this.data);
					this.close();
				}
			});
		}

		const cancelBtn = buttonGroup.createEl('button', { text: '取消' });
		cancelBtn.addEventListener('click', () => {
			this.close();
		});
	}

	getStepTitle(): string {
		const titles = [
			'步骤 1/5: 基本信息',
			'步骤 2/5: 事件描述',
			'步骤 3/5: 五问分析 (5 Why)',
			'步骤 4/5: 认知谬误分析',
			'步骤 5/5: 行动计划'
		];
		return titles[this.step - 1];
	}

	renderBasicInfo(container: HTMLElement) {
		new Setting(container)
			.setName('错误标题')
			.setDesc('用简短的文字描述这个错误（将作为文件名）')
			.addText(text => text
				.setPlaceholder('例如：PPT制作失败')
				.setValue(this.data.title)
				.onChange(value => {
					this.data.title = value;
				}));

		new Setting(container)
			.setName('主题/关键词')
			.setDesc('用关键词概括这个错误的核心主题')
			.addText(text => text
				.setPlaceholder('例如：拖延、走神、PPT')
				.setValue(this.data.topic)
				.onChange(value => {
					this.data.topic = value;
				}));

		new Setting(container)
			.setName('严重程度')
			.setDesc('评估这个错误的严重程度')
			.addDropdown(dropdown => dropdown
				.addOption('低', '低')
				.addOption('中', '中')
				.addOption('高', '高')
				.setValue(this.data.level)
				.onChange(value => {
					this.data.level = value;
				}));
	}

	renderDescription(container: HTMLElement) {
		container.createEl('p', {
			text: '请详细描述发生了什么，包括时间、地点、具体情况等。',
			cls: 'modal-description'
		});

		const textarea = container.createEl('textarea', {
			cls: 'modal-textarea',
			placeholder: '例如：\n在项目答辩前一天晚上，我发现PPT有多处错误...\n当时的情况是...\n导致的结果是...'
		});
		textarea.value = this.data.description;
		textarea.addEventListener('change', () => {
			this.data.description = textarea.value;
		});
	}

	renderFiveWhys(container: HTMLElement) {
		container.createEl('p', {
			text: '通过"5 Why"方法深入挖掘问题的根本原因。每一个"为什么"都基于上一个答案。请静下心来，自己逐步追问，这是深度自省的关键环节。',
			cls: 'modal-description'
		});

		const whyContainer = container.createDiv({ cls: 'five-whys-container' });

		for (let i = 0; i < 5; i++) {
			const whyDiv = whyContainer.createDiv({ cls: 'why-item' });
			
			whyDiv.createEl('label', { text: `为什么 ${i + 1}？` });
			
			const input = whyDiv.createEl('input', {
				type: 'text',
				placeholder: i === 0 ? '例如：为什么会出现这个错误？' : '基于上一个答案继续追问...',
				cls: 'why-input'
			});
			
			if (this.data.fiveWhys[i]) {
				input.value = this.data.fiveWhys[i];
			}
			
			input.addEventListener('change', () => {
				this.data.fiveWhys[i] = input.value;
			});
		}
	}

	renderCognitiveBias(container: HTMLElement) {
		container.createEl('p', {
			text: '分析这个错误背后涉及哪些认知谬误（如确认偏误、规划谬误、过度自信等）',
			cls: 'modal-description'
		});

		// 常见认知谬误提示
		const biasHints = container.createDiv({ cls: 'bias-hints' });
		biasHints.createEl('p', { text: '💡 常见认知谬误：' });
		const biasList = biasHints.createEl('ul');
		[
			'确认偏误：只关注支持自己观点的信息',
			'可得性启发：被容易想到的信息影响判断',
			'规划谬误：低估完成任务所需时间',
			'过度自信：高估自己的能力',
			'当下偏好：偏好即时满足而非长期利益',
			'沉没成本谬误：因为已投入而继续错误决策'
		].forEach(bias => {
			biasList.createEl('li', { text: bias });
		});

		// AI辅助按钮
		const aiBtn = container.createEl('button', {
			text: '🤖 让 AI 帮我分析认知谬误',
			cls: 'modal-ai-btn'
		});
		aiBtn.addEventListener('click', async () => {
			if (!this.data.description) {
				new Notice('请先完成事件描述');
				return;
			}

			aiBtn.disabled = true;
			aiBtn.textContent = '分析中...';

		try {
			const bias = await this.plugin.aiService.analyzeCognitiveBias(
					this.data.description
				);
				this.data.cognitiveBias = bias;
				this.renderStep(); // 重新渲染
				new Notice('AI 分析完成');
			} catch (error) {
				new Notice('AI 分析失败: ' + error.message);
				aiBtn.disabled = false;
				aiBtn.textContent = '🤖 让 AI 帮我分析认知谬误';
			}
		});

		const textarea = container.createEl('textarea', {
			cls: 'modal-textarea',
			placeholder: '例如：\n这个错误主要涉及规划谬误，我严重低估了完成PPT所需的时间...'
		});
		textarea.value = this.data.cognitiveBias;
		textarea.addEventListener('change', () => {
			this.data.cognitiveBias = textarea.value;
		});
	}

	renderActionPlan(container: HTMLElement) {
		container.createEl('p', {
			text: '基于以上分析，制定具体的行动计划来避免重复犯错',
			cls: 'modal-description'
		});

		// 解决方案（简短）
		new Setting(container)
			.setName('核心解决方案')
			.setDesc('用一句话总结解决方案（会显示在元数据中）')
			.addText(text => text
				.setPlaceholder('例如：提前做好，交叉检验，保持专注')
				.setValue(this.data.solution)
				.onChange(value => {
					this.data.solution = value;
				}));

		container.createEl('h4', { text: '详细行动计划' });

		// AI按钮组
		const aiButtonGroup = container.createDiv({ cls: 'ai-button-group' });
		
		// AI辅助按钮
		const aiBtn = aiButtonGroup.createEl('button', {
			text: '🤖 让 AI 帮我制定行动计划',
			cls: 'modal-ai-btn'
		});
		
		// 自定义提示词按钮
		const customPromptBtn = aiButtonGroup.createEl('button', {
			text: this.showCustomPrompt ? '📝 隐藏自定义提示词' : '📝 自定义AI提示词',
			cls: 'modal-custom-prompt-btn'
		});
		
		customPromptBtn.addEventListener('click', () => {
			this.showCustomPrompt = !this.showCustomPrompt;
			if (this.showCustomPrompt && !this.customPrompt) {
				// 第一次打开时，生成默认提示词
				this.customPrompt = this.generateDefaultPrompt();
			}
			this.renderStep();
		});
		
		// 自定义提示词编辑区域
		if (this.showCustomPrompt) {
			const promptContainer = container.createDiv({ cls: 'custom-prompt-container' });
			promptContainer.createEl('p', {
				text: '💡 提示：您可以编辑下面的提示词来自定义AI生成的行动计划。上下文信息会自动填充。',
				cls: 'custom-prompt-hint'
			});
			
			const promptTextarea = promptContainer.createEl('textarea', {
				cls: 'custom-prompt-textarea',
				placeholder: '在这里编辑AI提示词...'
			});
			promptTextarea.value = this.customPrompt;
			promptTextarea.addEventListener('change', () => {
				this.customPrompt = promptTextarea.value;
			});
		}

		aiBtn.addEventListener('click', async () => {
			if (!this.data.description) {
				new Notice('请先填写事件描述');
				return;
			}

			aiBtn.disabled = true;
			aiBtn.textContent = '生成中...';

		try {
			let plan: string;
			
			if (this.showCustomPrompt && this.customPrompt) {
				// 使用自定义提示词
				plan = await this.plugin.aiService.generateActionPlanWithCustomPrompt(
					this.data.description,
					{
						fiveWhys: this.data.fiveWhys,
						cognitiveBias: this.data.cognitiveBias
					},
					this.customPrompt
				);
			} else {
				// 使用默认提示词
				plan = await this.plugin.aiService.generateActionPlan(
					this.data.description,
					{
						fiveWhys: this.data.fiveWhys,
						cognitiveBias: this.data.cognitiveBias
					}
				);
			}
				
				this.data.actionPlan = plan;
				this.renderStep(); // 重新渲染
				new Notice('行动计划已生成');
			} catch (error) {
				new Notice('生成失败: ' + error.message);
				aiBtn.disabled = false;
				aiBtn.textContent = '🤖 让 AI 帮我制定行动计划';
			}
		});

		const textarea = container.createEl('textarea', {
			cls: 'modal-textarea',
			placeholder: '例如：\n1. 预防措施：任何PPT都要提前3天开始准备\n2. 检查清单：...\n3. 提醒机制：...'
		});
		textarea.value = this.data.actionPlan;
		textarea.addEventListener('change', () => {
			this.data.actionPlan = textarea.value;
		});
	}

	generateDefaultPrompt(): string {
		// 生成默认的提示词模板，包含上下文
		let prompt = `我正在为一个错误创建行动计划。请基于以下信息，帮我制定具体可执行的行动计划。

## 错误描述
${this.data.description || '(未填写)'}

## 5 Why 根因分析
${this.data.fiveWhys.filter(w => w).map((why, i) => `${i + 1}. ${why}`).join('\n') || '(未完成)'}

## 认知谬误分析
${this.data.cognitiveBias || '(未填写)'}

## 要求
请制定具体的行动计划，包括：
1. **预防措施**：如何避免这个错误再次发生
2. **检查清单**：日常可以检查的事项
3. **提醒机制**：如何设置提醒和监控
4. **应急预案**：如果问题再次发生，如何快速应对

请使用 SMART 原则（具体、可衡量、可达成、相关性、时限性）来制定计划。`;

		return prompt;
	}

	validateCurrentStep(): boolean {
		switch (this.step) {
			case 1:
				if (!this.data.title) {
					new Notice('请填写错误标题');
					return false;
				}
				return true;
			case 2:
				if (!this.data.description) {
					new Notice('请填写事件描述');
					return false;
				}
				return true;
			default:
				return true;
		}
	}
}

