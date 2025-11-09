import { App, Plugin, PluginSettingTab, Setting, WorkspaceLeaf, Notice, TFile, TextComponent } from 'obsidian';
import { RiskAnalysisView, VIEW_TYPE_RISK_ANALYSIS } from './views/RiskAnalysisView';
import { ErrorRecordModal } from './modals/ErrorRecordModal';
import { ErrorScanner } from './services/ErrorScanner';
import { RiskAnalyzer } from './services/RiskAnalyzer';
import { AIServiceInterface, AIProvider } from './services/AIServiceInterface';
import { AIServiceFactory } from './services/AIServiceFactory';
import { ProfileManager, UserProfile, CompressedError } from './services/ProfileManager';

interface PlanningRiskAdvisorSettings {
	// AI服务配置
	aiProvider: AIProvider;
	apiKey: string;
	apiEndpoint: string;
	model: string;
	
	// 其他配置
	errorRecordsPath: string;
	autoScanOnOpen: boolean;
	autoUpdateProfile: boolean;
}

interface PlanningRiskAdvisorData {
	settings: PlanningRiskAdvisorSettings;
	userProfile: UserProfile | null;
	compressedErrors: CompressedError[];
}

const DEFAULT_SETTINGS: PlanningRiskAdvisorSettings = {
	aiProvider: AIProvider.KIMI,
	apiKey: '',
	apiEndpoint: 'https://api.moonshot.cn/v1/chat/completions',
	model: 'moonshot-v1-8k',
	errorRecordsPath: '300沉淀/310自省/311不贰过',
	autoScanOnOpen: false,
	autoUpdateProfile: true
}

export default class PlanningRiskAdvisorPlugin extends Plugin {
	settings: PlanningRiskAdvisorSettings;
	errorScanner: ErrorScanner;
	riskAnalyzer: RiskAnalyzer;
	aiService: AIServiceInterface;
	profileManager: ProfileManager;
	currentProvider: AIProvider = DEFAULT_SETTINGS.aiProvider;

	async onload() {
		// 先加载设置
		await this.loadSettings();
		
		// 根据配置创建AI服务
		this.aiService = AIServiceFactory.createService({
			provider: this.settings.aiProvider,
			apiKey: this.settings.apiKey,
			apiEndpoint: this.settings.apiEndpoint,
			model: this.settings.model
		});
		this.currentProvider = this.settings.aiProvider;
		
		// 初始化其他服务
		this.errorScanner = new ErrorScanner(this.app, this.settings.errorRecordsPath);
		this.profileManager = new ProfileManager(this.aiService);
		this.riskAnalyzer = new RiskAnalyzer(this.aiService, this.errorScanner, this.profileManager);

		// 注册视图
		this.registerView(
			VIEW_TYPE_RISK_ANALYSIS,
			(leaf) => new RiskAnalysisView(leaf, this)
		);

		// 添加侧边栏图标
		this.addRibbonIcon('alert-triangle', '风险分析', async () => {
			await this.activateView();
		});

		// 添加命令：分析当前规划
		this.addCommand({
			id: 'analyze-current-plan',
			name: '分析当前规划的风险',
			editorCallback: async (editor, view) => {
				const content = editor.getValue();
				if (!content || content.trim().length === 0) {
					new Notice('当前文档为空，无法进行风险分析');
					return;
				}

				await this.activateView();
				const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_RISK_ANALYSIS);
				if (leaves.length > 0) {
					const view = leaves[0].view as RiskAnalysisView;
					await view.analyzeContent(content);
				}
			}
		});

		// 添加命令：创建标准化错误记录
		this.addCommand({
			id: 'create-error-record',
			name: '创建标准化错误记录',
			callback: () => {
				new ErrorRecordModal(this.app, this, async (result) => {
					await this.createErrorRecord(result);
				}).open();
			}
		});

		// 添加命令：刷新错误库
		this.addCommand({
			id: 'refresh-error-database',
			name: '刷新错误记录库',
			callback: async () => {
				await this.refreshErrorDatabase();
			}
		});

		// 添加命令：生成用户画像
		this.addCommand({
			id: 'generate-user-profile',
			name: '生成/更新用户画像',
			callback: async () => {
				await this.generateUserProfile();
			}
		});

		// 添加设置标签页
		this.addSettingTab(new PlanningRiskAdvisorSettingTab(this.app, this));

		console.log('DelightFault 插件已加载');
	}

	onunload() {
		console.log('DelightFault 插件已卸载');
	}

	async activateView() {
		const { workspace } = this.app;

		let leaf: WorkspaceLeaf | null = null;
		const leaves = workspace.getLeavesOfType(VIEW_TYPE_RISK_ANALYSIS);

		if (leaves.length > 0) {
			leaf = leaves[0];
		} else {
			leaf = workspace.getRightLeaf(false);
			await leaf?.setViewState({ type: VIEW_TYPE_RISK_ANALYSIS, active: true });
		}

		if (leaf) {
			workspace.revealLeaf(leaf);
		}
	}

	async createErrorRecord(data: any) {
		const { errorRecordsPath } = this.settings;
		const fileName = `${data.title}.md`;
		const filePath = `${errorRecordsPath}/${fileName}`;

		// 构建文件内容
		const content = this.buildErrorRecordContent(data);

		try {
			const file = this.app.vault.getAbstractFileByPath(filePath);
			if (file) {
				new Notice('该文件已存在，请选择其他名称');
				return;
			}

			await this.app.vault.create(filePath, content);
			new Notice(`错误记录已创建：${fileName}`);

			// 打开新创建的文件
			const newFile = this.app.vault.getAbstractFileByPath(filePath);
			if (newFile instanceof TFile) {
				const leaf = this.app.workspace.getLeaf(false);
				await leaf.openFile(newFile);
			}

			// 自动更新错误库和用户画像
			await this.handlePostErrorCreation();
		} catch (error) {
			new Notice('创建文件失败：' + error.message);
			console.error('Error creating file:', error);
		}
	}

	async handlePostErrorCreation() {
		// 刷新错误记录库（重新扫描）
		const previousCount = this.errorScanner.getErrorRecords().length;
		await this.errorScanner.scanErrorRecords();
		const currentCount = this.errorScanner.getErrorRecords().length;
		
		// 检查是否启用自动更新画像
		if (this.settings.autoUpdateProfile) {
			const compressedErrors = this.profileManager.getCompressedErrors();
			
			// 如果已有压缩数据，使用增量压缩；否则使用全量压缩
			if (compressedErrors.length > 0 && currentCount > previousCount) {
				// 增量压缩：只压缩新增的错误记录
				new Notice('正在使用AI增量压缩新错误记录...');
				try {
					// 获取所有错误记录
					const allErrors = this.errorScanner.getErrorRecords();
					// 找出新增的错误记录（通过对比文件路径）
					const existingPaths = new Set(compressedErrors.map(e => e.filePath));
					const newErrors = allErrors.filter(e => !existingPaths.has(e.filePath));
					
					if (newErrors.length > 0) {
						console.log(`🆕 [调试] 发现${newErrors.length}条新错误记录，执行增量压缩`);
						await this.profileManager.compressErrorsIncremental(newErrors);
						
						// 更新用户画像
						await this.profileManager.analyzeUserProfile(allErrors);
						await this.saveSettings();
						
						new Notice(`✅ 增量更新完成！新增${newErrors.length}条记录（共${currentCount}条）`);
					} else {
						new Notice('✅ 错误记录库已更新，无新增记录');
					}
				} catch (error) {
					console.error('增量压缩失败:', error);
					new Notice('⚠️ 增量更新失败，可稍后手动重新生成画像');
				}
			} else {
				// 全量压缩：首次生成或需要重建
				new Notice('正在使用AI全量压缩所有错误记录...');
				try {
					await this.generateUserProfile();
					new Notice(`✅ 用户画像已生成（共${currentCount}条错误记录）`);
				} catch (error) {
					console.error('全量压缩失败:', error);
					new Notice('⚠️ 画像生成失败，可稍后手动重试');
				}
			}
		} else {
			// 如果未启用自动更新，提示用户
			new Notice(`错误记录库已更新（${currentCount}条）。建议更新用户画像以优化分析效果。`, 5000);
		}
	}

	buildErrorRecordContent(data: any): string {
		let content = '#不贰过\n';
		content += `topic:: ${data.topic || ''}\n`;
		content += `repeat:: ${data.repeat || ''}\n`;
		content += `level:: ${data.level || '中'}\n`;
		content += `type:: ${data.type || ''}\n`;
		content += `solution:: ${data.solution || ''}\n`;
		content += `#错误记录 #反省类笔记\n\n`;
		
		content += `## 事件描述\n${data.description || ''}\n\n`;
		
		if (data.fiveWhys && data.fiveWhys.length > 0) {
			content += `## 五问分析（5 Why）\n`;
			data.fiveWhys.forEach((why: string, index: number) => {
				content += `${index + 1}. ${why}\n`;
			});
			content += '\n';
		}
		
		if (data.cognitiveBias) {
			content += `## 认知谬误分析\n${data.cognitiveBias}\n\n`;
		}
		
		if (data.aiInsights) {
			content += `## AI 深度分析\n${data.aiInsights}\n\n`;
		}
		
		content += `## 行动计划\n${data.actionPlan || ''}\n\n`;
		
		return content;
	}

	async loadSettings() {
		const data: PlanningRiskAdvisorData = Object.assign(
			{
				settings: DEFAULT_SETTINGS,
				userProfile: null,
				compressedErrors: []
			},
			await this.loadData()
		);
		
		// 合并设置，确保新字段有默认值
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
		
		// 兼容旧版本配置（如果存在 kimiApiKey，迁移到新格式）
		if ((data.settings as any).kimiApiKey && !data.settings.apiKey) {
			this.settings.apiKey = (data.settings as any).kimiApiKey;
			this.settings.apiEndpoint = (data.settings as any).kimiApiEndpoint || DEFAULT_SETTINGS.apiEndpoint;
			this.settings.aiProvider = AIProvider.KIMI;
			console.log('✅ 已迁移旧版本Kimi配置到新格式');
		}
		
		// 加载用户画像和压缩的错误记录
		if (this.profileManager) {
			this.profileManager.setProfile(data.userProfile);
			this.profileManager.setCompressedErrors(data.compressedErrors || []);
		}

		// 更新服务配置
		if (this.aiService) {
			this.aiService.updateConfig(this.settings.apiKey, this.settings.apiEndpoint, this.settings.model);
		}
		if (this.errorScanner) {
			this.errorScanner.updatePath(this.settings.errorRecordsPath);
		}
	}

	async saveSettings() {
		const data: PlanningRiskAdvisorData = {
			settings: this.settings,
			userProfile: this.profileManager?.getProfile() || null,
			compressedErrors: this.profileManager?.getCompressedErrors() || []
		};
		
		await this.saveData(data);
		
		const providerChanged = this.currentProvider !== this.settings.aiProvider;
		const serviceMissing = !this.aiService;

		if (serviceMissing || providerChanged) {
			console.log('🔄 AI提供商已更改或服务缺失，重新创建服务');
			this.aiService = AIServiceFactory.createService({
				provider: this.settings.aiProvider,
				apiKey: this.settings.apiKey,
				apiEndpoint: this.settings.apiEndpoint,
				model: this.settings.model
			});
			this.currentProvider = this.settings.aiProvider;
			
			// 更新依赖AI服务的组件
			this.profileManager = new ProfileManager(this.aiService);
			this.profileManager.setProfile(data.userProfile);
			this.profileManager.setCompressedErrors(data.compressedErrors);
			this.riskAnalyzer = new RiskAnalyzer(this.aiService, this.errorScanner, this.profileManager);
		} else {
			// 只更新配置
			this.aiService.updateConfig(this.settings.apiKey, this.settings.apiEndpoint, this.settings.model);
		}
		
		if (this.errorScanner) {
			this.errorScanner.updatePath(this.settings.errorRecordsPath);
		}
	}

	async refreshErrorDatabase() {
		new Notice('正在刷新错误记录库...');
		await this.errorScanner.scanErrorRecords();
		new Notice('错误记录库已更新');
		
		// 询问是否更新用户画像
		const errorCount = this.errorScanner.getErrorRecords().length;
		if (errorCount > 0) {
			new Notice(`扫描到${errorCount}条错误记录。建议更新用户画像以优化分析效果。`, 5000);
		}
	}

	async generateUserProfile() {
		let errorRecords = this.errorScanner.getErrorRecords();
		
		// 如果还没扫描过，先扫描
		if (errorRecords.length === 0) {
			new Notice('正在扫描错误记录库...');
			errorRecords = await this.errorScanner.scanErrorRecords();
		}
		
		if (errorRecords.length === 0) {
			new Notice('错误记录库为空，无法生成用户画像');
			return;
		}

		new Notice(`正在使用AI全量压缩和分析 ${errorRecords.length} 条错误记录，请稍候...`);

		try {
			// 使用AI全量压缩错误记录
			const compressed = await this.profileManager.compressErrors(errorRecords);
			
			// 生成用户画像
			const profile = await this.profileManager.analyzeUserProfile(errorRecords);
			
			// 保存
			await this.saveSettings();
			
			// 统计压缩效果
			const originalSize = errorRecords.reduce((sum, e) => sum + e.content.length, 0);
			const compressedSize = compressed.reduce((sum, e) => sum + e.summary.length, 0);
			const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
			
			new Notice(`✅ 用户画像已生成！分析了${errorRecords.length}条记录，压缩率${compressionRatio}%`);
		} catch (error) {
			console.error('生成用户画像失败:', error);
			new Notice('❌ 生成用户画像失败: ' + error.message);
		}
	}
}

class PlanningRiskAdvisorSettingTab extends PluginSettingTab {
	plugin: PlanningRiskAdvisorPlugin;

	constructor(app: App, plugin: PlanningRiskAdvisorPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: 'DelightFault 设置' });

		// AI服务配置
		containerEl.createEl('h3', { text: 'AI 服务配置' });

		// AI提供商选择
		new Setting(containerEl)
			.setName('AI 提供商')
			.setDesc('选择您想使用的AI服务提供商')
			.addDropdown(dropdown => {
				dropdown
					.addOption(AIProvider.KIMI, AIServiceFactory.getProviderDisplayName(AIProvider.KIMI))
					.addOption(AIProvider.OPENAI, AIServiceFactory.getProviderDisplayName(AIProvider.OPENAI))
					.addOption(AIProvider.CLAUDE, AIServiceFactory.getProviderDisplayName(AIProvider.CLAUDE))
					.addOption(AIProvider.QWEN, AIServiceFactory.getProviderDisplayName(AIProvider.QWEN))
					.addOption(AIProvider.DEEPSEEK, AIServiceFactory.getProviderDisplayName(AIProvider.DEEPSEEK))
					.setValue(this.plugin.settings.aiProvider)
					.onChange(async (value: AIProvider) => {
						this.plugin.settings.aiProvider = value;
						
						// 自动填充默认配置
						const defaultConfig = AIServiceFactory.getDefaultConfig(value);
						this.plugin.settings.apiEndpoint = defaultConfig.endpoint;
						this.plugin.settings.model = defaultConfig.model;
						
						await this.plugin.saveSettings();
						// 重新渲染设置页面以显示新的模型选项
						this.display();
					});
			});

		// API Key
		new Setting(containerEl)
			.setName('API Key')
			.setDesc(this.getAPIKeyDescription(this.plugin.settings.aiProvider))
			.addText(text => text
				.setPlaceholder('输入 API Key')
				.setValue(this.plugin.settings.apiKey)
				.onChange(async (value) => {
					this.plugin.settings.apiKey = value;
					await this.plugin.saveSettings();
				}));

		// API 端点
		new Setting(containerEl)
			.setName('API 端点')
			.setDesc('API 端点地址（一般无需修改，除非使用代理或自定义端点）')
			.addText(text => text
				.setPlaceholder('API 端点')
				.setValue(this.plugin.settings.apiEndpoint)
				.onChange(async (value) => {
					this.plugin.settings.apiEndpoint = value;
					await this.plugin.saveSettings();
				}));

		// 模型选择
		const models = AIServiceFactory.getAvailableModels(this.plugin.settings.aiProvider);
		const currentModel = this.plugin.settings.model;
		const isCustomModel = !models.includes(currentModel);
		
		// 获取模型描述
		const modelDesc = AIServiceFactory.getModelDescription(
			this.plugin.settings.aiProvider,
			currentModel
		);
		
		const modelSetting = new Setting(containerEl)
			.setName('模型')
			.setDesc(isCustomModel 
				? `当前使用自定义模型：${currentModel}` 
				: `${modelDesc} | 支持自定义任意模型名称`
			);
		
		let customModelInput: TextComponent | undefined;

		modelSetting.addDropdown(dropdown => {
			models.forEach(model => {
				dropdown.addOption(model, model);
			});
			dropdown.addOption('__custom__', '🔧 自定义模型...');
			
			dropdown.setValue(isCustomModel ? '__custom__' : currentModel)
				.onChange(async (value) => {
					if (value === '__custom__') {
						// 显示自定义输入框
						customModelInput?.setDisabled(false);
						customModelInput?.inputEl.focus();
					} else {
						// 使用预设模型
						customModelInput?.setDisabled(true);
						this.plugin.settings.model = value;
						await this.plugin.saveSettings();
					}
				});
		});
		
		// 添加自定义模型输入框
		modelSetting.addText(text => {
			customModelInput = text;
			text.setPlaceholder('输入自定义模型名称')
				.setValue(isCustomModel ? currentModel : '')
				.setDisabled(!isCustomModel)
				.onChange(async (value) => {
					if (value.trim()) {
						this.plugin.settings.model = value.trim();
						await this.plugin.saveSettings();
					}
				});
			
			// 添加样式使其更明显
			text.inputEl.style.marginLeft = '8px';
			text.inputEl.style.minWidth = '200px';
			
			return text;
		});

		// 错误记录配置
		containerEl.createEl('h3', { text: '错误记录配置' });

		new Setting(containerEl)
			.setName('错误记录文件夹路径')
			.setDesc('存放"不贰过"错误记录的文件夹路径')
			.addText(text => text
				.setPlaceholder('300沉淀/310自省/311不贰过')
				.setValue(this.plugin.settings.errorRecordsPath)
				.onChange(async (value) => {
					this.plugin.settings.errorRecordsPath = value;
					await this.plugin.saveSettings();
				}));

		// 风险分析配置
		containerEl.createEl('h3', { text: '风险分析配置' });

		new Setting(containerEl)
			.setName('风险等级阈值')
			.setDesc('只显示此等级及以上的风险')
			.addDropdown(dropdown => dropdown
				.addOption('low', '低（显示所有风险）')
				.addOption('medium', '中（显示中高风险）')
				.addOption('high', '高（只显示高风险）')
				.setValue(this.plugin.settings.riskLevelThreshold)
				.onChange(async (value: any) => {
					this.plugin.settings.riskLevelThreshold = value;
					await this.plugin.saveSettings();
				}));

		// 用户画像管理
		containerEl.createEl('h3', { text: '用户画像管理' });

		const profile = this.plugin.profileManager.getProfile();
		const compressedErrors = this.plugin.profileManager.getCompressedErrors();

		// 自动更新画像开关
		new Setting(containerEl)
			.setName('创建错误记录后自动更新画像')
			.setDesc('启用后，每次创建新的错误记录时会自动更新用户画像。这会消耗少量Token，但能保持画像最新。')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.autoUpdateProfile)
				.onChange(async (value) => {
					this.plugin.settings.autoUpdateProfile = value;
					await this.plugin.saveSettings();
				}));

		// 显示当前画像信息
		if (profile) {
			const profileInfo = containerEl.createDiv({ cls: 'profile-info' });
			profileInfo.createEl('p', { text: `📊 画像生成时间：${new Date(profile.lastUpdated).toLocaleString('zh-CN')}` });
			profileInfo.createEl('p', { text: `📝 分析错误数：${profile.totalErrors} 条` });
			profileInfo.createEl('p', { text: `🏷️ 常见模式：${profile.commonPatterns.slice(0, 5).join('、')}` });
			profileInfo.createEl('p', { text: `💾 压缩后：${compressedErrors.length} 条` });
			
			const summaryDiv = profileInfo.createDiv({ cls: 'profile-summary' });
			summaryDiv.createEl('strong', { text: '画像摘要：' });
			summaryDiv.createEl('p', { text: profile.summary });

			// 显示性格特点
			if (profile.personalityTraits && profile.personalityTraits.length > 0) {
				const traitsDiv = profileInfo.createDiv({ cls: 'profile-traits' });
				traitsDiv.createEl('strong', { text: '性格特点：' });
				const traitsText = traitsDiv.createEl('span', { cls: 'profile-traits-text' });
				traitsText.setText(profile.personalityTraits.join('、'));
			}
		} else {
			containerEl.createEl('p', {
				text: '尚未生成用户画像。生成用户画像可以优化AI分析效果并减少Token消耗（约节省78%）。',
				cls: 'setting-item-description'
			});
		}

		new Setting(containerEl)
			.setName('手动生成/更新用户画像')
			.setDesc(profile ? '重新生成用户画像（将分析所有错误记录，可能需要消耗一些Token）' : '首次生成用户画像（建议在有5条以上错误记录后生成）')
			.addButton(button => button
				.setButtonText(profile ? '重新生成' : '立即生成')
				.setCta()
				.onClick(async () => {
					button.setDisabled(true);
					button.setButtonText('生成中...');
					try {
						await this.plugin.generateUserProfile();
						// 重新渲染设置页面
						this.display();
					} catch (error) {
						button.setDisabled(false);
						button.setButtonText(profile ? '重新生成' : '立即生成');
					}
				}));
	}

	/**
	 * 根据AI提供商返回对应的API Key描述
	 */
	private getAPIKeyDescription(provider: AIProvider): string {
		switch (provider) {
			case AIProvider.KIMI:
				return '在 https://platform.moonshot.cn/ 获取';
			case AIProvider.OPENAI:
				return '在 https://platform.openai.com/ 获取';
			case AIProvider.CLAUDE:
				return '在 https://console.anthropic.com/ 获取';
			case AIProvider.QWEN:
				return '在 https://dashscope.console.aliyun.com/ 获取';
			case AIProvider.DEEPSEEK:
				return '在 https://platform.deepseek.com/ 获取';
			default:
				return '请输入您的 API Key';
		}
	}
}

