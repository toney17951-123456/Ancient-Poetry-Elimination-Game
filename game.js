window.addEventListener('load', () => {
    // 游戏状态变量
    let currentDifficulty = 'primary';
    let score = 0;
    let level = 1;
    let selectedBalls = [];
    let gameActive = false;
    let poemsData = {};
    let currentPoems = [];
    let currentPairs = [];
    let totalPairs = 0;
    let completedPairs = 0;
    let hintCount = 3; // 提示次数限制
    let hintElement = null; // 提示元素引用
    let lastActionTime = Date.now(); // 上次操作时间
    let autoHintTimer = null; // 自动提示计时器
    const AUTO_HINT_DELAY = 30000; // 自动提示延迟时间(毫秒)

    // DOM元素
    const difficultySelectionScreen = document.getElementById('difficulty-selection');
    const gameScreen = document.getElementById('game-screen');
    const gameOverScreen = document.getElementById('game-over');
    const difficultyButtons = document.querySelectorAll('.difficulty-btn');
    const gameContainer = document.getElementById('game-container');
    const scoreElement = document.getElementById('score');
    const levelElement = document.getElementById('level');
    const finalScoreElement = document.getElementById('final-score');
    const restartButton = document.getElementById('restart-btn');
    const backToMenuButton = document.getElementById('back-to-menu-btn');
    const hintCountElement = document.querySelector('.hint-count');

    // 加载诗词数据
    async function loadPoemsData() {
        try {
            console.log('开始加载诗词数据');
            poemsData = { primary: [], intermediate: [], advanced: [] };

            // 加载合并后的诗词文件
            const allPoemsUrl = window.location.origin + '/all_poems.json?t=' + new Date().getTime();
            console.log('请求合并诗词文件URL:', allPoemsUrl);
            const allPoemsResponse = await fetch(allPoemsUrl, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'same-origin'
            });

            if (allPoemsResponse.ok) {
                const allPoemsText = await allPoemsResponse.text();
                const allPoemsData = JSON.parse(allPoemsText);
                console.log('合并诗词数据解析成功');
                mergePoemsData(poemsData, allPoemsData);
            } else {
                console.warn('合并诗词文件加载失败，状态码:', allPoemsResponse.status);
                alert('诗词数据加载失败，请检查all_poems.json文件是否存在');
            }

            // 验证数据格式
            if (!poemsData.primary || !poemsData.intermediate || !poemsData.advanced) {
                console.error('诗词数据格式不正确，缺少难度级别数据');
                alert('诗词数据格式不正确，请检查诗词文件');
            } else {
                console.log('诗词数据格式验证通过');
                console.log('各级别诗词数量: 初级', poemsData.primary.length, '中级', poemsData.intermediate.length, '高级', poemsData.advanced.length);
            }
        } catch (error) {
            console.error('加载诗词数据失败:', error);
            // 显示更详细的错误信息
            let errorMessage = '加载诗词数据失败';
            if (error.message.includes('Failed to fetch')) {
                errorMessage += '，可能是网络问题或服务器未启动';
            } else if (error.message.includes('404')) {
                errorMessage += '，未找到诗词文件';
            } else if (error.message.includes('CORS')) {
                errorMessage += '，存在跨域问题';
            }
            errorMessage += '\n\n详细错误:\n' + error.message;
            errorMessage += '\n\n请确保服务器正在运行且诗词文件位于正确位置';
            alert(errorMessage);
        }
    }

    // 合并诗词数据
    function mergePoemsData(target, source) {
        // 直接替换目标数据
        if (source.primary && Array.isArray(source.primary)) {
            target.primary = source.primary;
            console.log('加载初级诗词数量:', source.primary.length);
        }
        if (source.intermediate && Array.isArray(source.intermediate)) {
            target.intermediate = source.intermediate;
            console.log('加载中级诗词数量:', source.intermediate.length);
        }
        if (source.advanced && Array.isArray(source.advanced)) {
            target.advanced = source.advanced;
            console.log('加载高级诗词数量:', source.advanced.length);
        }
    }

    // 显示帮助信息
    function showHelpMessage() {
        const helpElement = document.createElement('div');
        helpElement.classList.add('help-message');
        helpElement.innerHTML = `
            <div class="help-content">
                <h3>游戏帮助</h3>
                <p>1. 按顺序选择连续的诗句进行消除</p>
                <p>2. 空格键: 使用提示 (剩余次数: <span id="help-hint-count">${hintCount}</span>)</p>
                <p>3. 30秒未操作将自动显示提示</p>
            </div>
        `;

        // 添加到游戏屏幕
        gameScreen.appendChild(helpElement);

        // 设置样式
        helpElement.style.position = 'fixed';
        helpElement.style.top = '50%';
        helpElement.style.left = '50%';
        helpElement.style.transform = 'translate(-50%, -50%)';
        helpElement.style.backgroundColor = 'rgba(255, 255, 255, 0.95)';
        helpElement.style.padding = '25px';
        helpElement.style.borderRadius = '12px';
        helpElement.style.boxShadow = '0 8px 24px rgba(0, 0, 0, 0.15)';
        helpElement.style.zIndex = '1000';
        helpElement.style.textAlign = 'left';
        helpElement.style.width = '320px';

        // 添加关闭按钮
        const closeButton = document.createElement('button');
        closeButton.textContent = '开始游戏';
        closeButton.style.marginTop = '20px';
        closeButton.style.padding = '8px 16px';
        closeButton.style.backgroundColor = 'var(--primary-gradient)';
        closeButton.style.color = 'white';
        closeButton.style.border = 'none';
        closeButton.style.borderRadius = '20px';
        closeButton.style.cursor = 'pointer';
        closeButton.style.width = '100%';
        helpElement.querySelector('.help-content').appendChild(closeButton);

        // 关闭按钮点击事件
        closeButton.addEventListener('click', () => {
            helpElement.style.opacity = '0';
            helpElement.style.transition = 'opacity 0.5s ease';
            setTimeout(() => {
                if (helpElement.parentNode === gameScreen) {
                    gameScreen.removeChild(helpElement);
                }
            }, 500);
        });
    }

    // 初始化游戏
    async function init() {
        console.log('开始初始化游戏');

        // 检查DOM元素是否存在
        if (!difficultySelectionScreen || !gameScreen || !gameOverScreen || !hintButton || !hintCountElement) {
            console.error('游戏DOM元素缺失');
            alert('游戏界面元素缺失，请刷新页面重试');
            return;
        }

        await loadPoemsData();
        setupEventListeners();
        console.log('游戏初始化完成，等待用户选择难度');

        // 确保难度选择界面可见
        difficultySelectionScreen.classList.remove('hidden');
        gameScreen.classList.add('hidden');
        gameOverScreen.classList.add('hidden');
        updateHintCount();
    }

    // 设置事件监听器
    function setupEventListeners() {
        console.log('设置事件监听器');
        // 难度选择按钮
        difficultyButtons.forEach(button => {
            console.log('为难度按钮添加点击事件:', button.textContent);
            button.addEventListener('click', () => {
                console.log('难度按钮被点击:', button.textContent);
                currentDifficulty = button.getAttribute('data-difficulty');
                startGame();
            });
        });

        // 重新开始按钮
        console.log('为重新开始按钮添加点击事件');
        restartButton.addEventListener('click', () => {
            console.log('重新开始按钮被点击');
            startGame();
        });

        // 返回菜单按钮
        console.log('为返回菜单按钮添加点击事件');
        backToMenuButton.addEventListener('click', () => {
            console.log('返回菜单按钮被点击');
            showDifficultySelection();
        });

        // 键盘快捷键监听 - 使用空格键触发提示
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && gameActive && hintCount > 0 && gameContainer.children.length > 0) {
                e.preventDefault();
                showHint();
                hintCount--;
                updateHintCount();
            }
        });

        // 监听游戏操作，更新最后操作时间
        gameContainer.addEventListener('click', () => {
            if (gameActive) {
                updateLastActionTime();
            }
        });
    }

    // 开始游戏
    function startGame() {
        console.log('开始游戏，难度级别:', currentDifficulty);
        // 重置游戏状态
        score = 0;
        level = 1;
        selectedBalls = [];
        gameActive = true;
        completedPairs = 0;
        hintCount = 3; // 重置提示次数
        updateLastActionTime();

        // 更新UI
        updateScore();
        updateLevel();
        updateHintCount();

        // 显示游戏屏幕
        difficultySelectionScreen.classList.add('hidden');
        gameOverScreen.classList.add('hidden');
        gameScreen.classList.remove('hidden');

        // 启动自动提示计时器
        startAutoHintTimer();
        console.log('游戏屏幕已显示');

        // 确保游戏屏幕可见
        if (gameScreen.classList.contains('hidden')) {
            console.error('游戏屏幕仍然隐藏');
            alert('游戏界面未能正确显示，请刷新页面重试');
        }

        // 清空游戏容器
        gameContainer.innerHTML = '';

        // 选择诗词
        selectPoems();
        console.log('已选择诗词数量:', currentPoems.length);
        console.log('生成的句子对数量:', currentPairs.length);

        if (currentPairs.length === 0) {
            console.error('没有生成句子对，请检查诗词数据');
            alert('未能生成游戏内容，请刷新页面重试');
            return;
        }

        // 生成小球
        generateBalls();
        console.log('已生成小球数量:', gameContainer.children.length);

        // 显示帮助信息
        setTimeout(showHelpMessage, 500);
    }

    // 选择诗词并生成随机配对
    function selectPoems() {
        currentPoems = [];
        currentPairs = [];

        console.log('开始选择诗词，难度级别:', currentDifficulty);
        let poemsToChooseFrom = [];
        
        // 根据难度选择不同范围的诗词
        if (currentDifficulty === 'primary') {
            poemsToChooseFrom = [...(poemsData.primary || [])];
        } else if (currentDifficulty === 'intermediate') {
            poemsToChooseFrom = [...(poemsData.primary || []), ...(poemsData.intermediate || [])];
        } else if (currentDifficulty === 'advanced') {
            poemsToChooseFrom = [...(poemsData.primary || []), ...(poemsData.intermediate || []), ...(poemsData.advanced || [])];
        }
        
        console.log('可选诗词数量:', poemsToChooseFrom.length);
        let numPoems = getNumPoemsForDifficulty(currentDifficulty);
        console.log('需要选择的诗词数量:', numPoems);

        // 确保有足够的诗词可供选择
        if (poemsToChooseFrom.length < numPoems) {
            console.warn('可选诗词数量不足，将使用所有可用诗词并提示用户');
            numPoems = poemsToChooseFrom.length;
            alert(`当前难度级别诗词数量不足，只能提供 ${numPoems} 个小球`);
        }

        // 打乱诗词顺序以增加随机性
        poemsToChooseFrom.sort(() => Math.random() - 0.5);

        // 选择指定数量的诗词
        const selectedPoems = poemsToChooseFrom.slice(0, numPoems);
        currentPoems = selectedPoems;
        console.log('已选择诗词数量:', currentPoems.length);

        // 为每首选中的诗词生成句子对
        selectedPoems.forEach(poem => {
            if (poem.content && poem.content.length >= 2) {
                // 为每首诗生成所有可能的句子对
                let poemVersePairs = [];
                for (let i = 0; i < poem.content.length - 1; i++) {
                    poemVersePairs.push({
                        first: poem.content[i],
                        second: poem.content[i + 1],
                        poemTitle: poem.title,
                        poemAuthor: poem.author,
                        dynasty: poem.author.split('·')[0] || '未知朝代'
                    });
                }

                // 打乱句子对顺序
                poemVersePairs.sort(() => Math.random() - 0.5);

                // 为每首诗选择最多2对句子（根据诗词长度调整）
                const pairsPerPoem = Math.min(2, Math.floor(poemVersePairs.length / 2));
                currentPairs.push(...poemVersePairs.slice(0, pairsPerPoem));

                console.log(`为《${poem.title}》选择了${pairsPerPoem}对句子`);
            }
        });

        // 打乱所有句子对的顺序
        currentPairs.sort(() => Math.random() - 0.5);

        totalPairs = currentPairs.length;
        console.log('生成的句子对总数:', totalPairs);

        // 输出选中的诗词标题列表，方便用户查看随机性
        console.log('本次游戏选中的诗词列表:');
        currentPoems.forEach(poem => {
            console.log(`- ${poem.title} (${poem.author})`);
        });
    }

    // 根据难度获取诗词数量，确保不超过实际可用数量
    function getNumPoemsForDifficulty(difficulty) {
        // 根据用户需求设置固定的诗词数量
        switch (difficulty) {
            case 'primary':
                return 14; // 初级难度固定14首
            case 'intermediate':
                return 22; // 中级难度固定22首
            case 'advanced':
                return 30; // 高级难度固定30首
            default:
                return 14;
        }
    }

    // 生成小球
    function generateBalls() {
        // 创建所有句子的数组
        let allVerses = [];
        currentPoems.forEach(poem => {
            poem.content.forEach(verse => {
                allVerses.push(verse);
            });
        });

        console.log('所有句子数量:', allVerses.length);

        // 随机排序
        allVerses.sort(() => Math.random() - 0.5);

        // 小球尺寸根据难度调整
        let ballSize = getBallSizeForDifficulty(currentDifficulty);
        console.log('小球尺寸:', ballSize);

        // 确保游戏容器有尺寸
        if (gameContainer.offsetWidth === 0 || gameContainer.offsetHeight === 0) {
            console.error('游戏容器尺寸为0，使用默认尺寸');
            // 设置默认尺寸
            gameContainer.style.width = '800px';
            gameContainer.style.height = '600px';
        }

        // 生成小球
        allVerses.forEach(verse => {
            const ball = document.createElement('div');
            ball.classList.add('ball');
            ball.classList.add(`${currentDifficulty}-ball`);
            ball.textContent = verse;
            ball.style.width = `${ballSize}px`;
            ball.style.height = `${ballSize}px`;
            ball.style.fontSize = `${ballSize / 6}px`;
            console.log('生成小球，内容:', verse);

            // 随机位置
            const maxX = gameContainer.offsetWidth - ballSize;
            const maxY = gameContainer.offsetHeight - ballSize;
            console.log('游戏容器尺寸:', gameContainer.offsetWidth, 'x', gameContainer.offsetHeight);
            console.log('最大坐标:', maxX, maxY);

            // 确保maxX和maxY为正数
            const safeMaxX = Math.max(100, maxX);
            const safeMaxY = Math.max(100, maxY);
            console.log('安全最大坐标:', safeMaxX, safeMaxY);

            const x = Math.floor(Math.random() * safeMaxX);
            const y = Math.floor(Math.random() * safeMaxY);
            console.log('小球位置:', x, y);

            ball.style.left = `${x}px`;
            ball.style.top = `${y}px`;

            // 随机动画延迟
            const delay = Math.random() * 2;
            ball.style.animationDelay = `${delay}s`;

            // 添加点击事件
            ball.addEventListener('click', () => handleBallClick(ball));
            console.log('已添加点击事件');

            gameContainer.appendChild(ball);
        });

        console.log('已生成小球数量:', gameContainer.children.length);

        // 验证小球是否成功添加
        if (gameContainer.children.length === 0) {
            console.error('未能生成小球，请检查诗词数据');
            alert('未能生成游戏元素，请刷新页面重试');
        } else {
            console.log('小球生成成功，游戏可以开始');
        }
    }

    // 根据难度获取小球尺寸
    function getBallSizeForDifficulty(difficulty) {
        switch (difficulty) {
            case 'primary':
                return 120;
            case 'intermediate':
                return 100;
            case 'advanced':
                return 80;
            default:
                return 120;
        }
    }

    // 处理小球点击
    function handleBallClick(ball) {
        if (!gameActive) {
            console.log('游戏未激活，无法点击小球');
            return;
        }

        console.log('点击小球:', ball.textContent);
        // 如果已经选中了两个小球，重置选择
        if (selectedBalls.length === 2) {
            console.log('已选中两个小球，重置选择');
            selectedBalls.forEach(b => b.classList.remove('selected'));
            selectedBalls = [];
        }

        // 添加选中状态
        ball.classList.add('selected');
        selectedBalls.push(ball);
        console.log('当前选中的小球数量:', selectedBalls.length);

        // 如果选中了两个小球，检查是否匹配
        if (selectedBalls.length === 2) {
            checkMatch();
        }
    }

    // 检查是否匹配
    function checkMatch() {
        const firstVerse = selectedBalls[0].textContent;
        const secondVerse = selectedBalls[1].textContent;
        console.log('检查匹配:', firstVerse, '和', secondVerse);

        // 查找是否有匹配的连续句子对
        const matchedPair = currentPairs.find(pair => 
            (pair.first === firstVerse && pair.second === secondVerse) || 
            (pair.first === secondVerse && pair.second === firstVerse) // 允许反向匹配
        );

        if (matchedPair) {
            console.log('匹配成功!');
            // 匹配成功
            score += 100;
            completedPairs++;
            updateScore();
            console.log('当前得分:', score, '已完成配对:', completedPairs, '/', totalPairs);

            // 显示诗词信息
        showPoemInfo(matchedPair);
        updateLastActionTime();

            // 移除小球
            selectedBalls.forEach(ball => {
                ball.style.transition = 'all 0.5s ease';
                ball.style.opacity = '0';
                ball.style.transform = 'scale(0)';

                setTimeout(() => {
                    if (ball.parentNode === gameContainer) {
                        gameContainer.removeChild(ball);
                    }
                }, 500);
            });

            selectedBalls = [];

            // 检查是否完成所有配对或升级
            checkLevelCompletion();
        } else {
            console.log('匹配失败!');
            // 匹配失败
            score -= 20;
            if (score < 0) score = 0;
            updateScore();
            console.log('当前得分:', score);

            // 显示错误提示
            showErrorMessage(firstVerse, secondVerse);

            // 取消选中状态
            setTimeout(() => {
                selectedBalls.forEach(b => b.classList.remove('selected'));
                selectedBalls = [];
            }, 1500);
        }
    }

    // 更新最后操作时间
    function updateLastActionTime() {
        lastActionTime = Date.now();
    }

    // 启动自动提示计时器
    function startAutoHintTimer() {
        // 清除之前的计时器
        if (autoHintTimer) {
            clearInterval(autoHintTimer);
            autoHintTimer = null;
        }

        // 设置新的计时器
        autoHintTimer = setInterval(checkAutoHint, 1000);
    }

    // 检查是否需要自动提示
    function checkAutoHint() {
        if (!gameActive || hintCount <= 0 || gameContainer.children.length === 0) {
            return;
        }

        const now = Date.now();
        if (now - lastActionTime >= AUTO_HINT_DELAY) {
            // 显示自动提示
            showAutoHint();
        }
    }

    // 显示自动提示
    function showAutoHint() {
        console.log('显示自动提示');
        showHint();
        hintCount--;
        updateHintCount();

        // 重置最后操作时间
        updateLastActionTime();
    }

    // 更新提示次数显示
    function updateHintCount() {
        hintCountElement.textContent = `提示次数: ${hintCount}`;
    }

    // 显示提示
    function showHint() {
        console.log('显示提示');
        // 移除之前的提示
        if (hintElement) {
            hintElement.remove();
            hintElement = null;
        }

        // 查找尚未匹配的句子对
        const remainingPairs = currentPairs.filter(pair => {
            // 检查这对句子是否都还在游戏容器中
            const firstExists = [...gameContainer.children].some(ball => ball.textContent === pair.first);
            const secondExists = [...gameContainer.children].some(ball => ball.textContent === pair.second);
            return firstExists && secondExists;
        });

        if (remainingPairs.length === 0) {
            console.log('没有剩余的配对可提示');
            return;
        }

        // 随机选择一个配对
        const randomIndex = Math.floor(Math.random() * remainingPairs.length);
        const hintPair = remainingPairs[randomIndex];

        // 找到对应的小球
        const firstBall = [...gameContainer.children].find(ball => ball.textContent === hintPair.first);
        const secondBall = [...gameContainer.children].find(ball => ball.textContent === hintPair.second);

        if (firstBall && secondBall) {
            // 高亮显示这两个小球
            firstBall.classList.add('hint-highlight');
            secondBall.classList.add('hint-highlight');

            // 创建提示信息
            hintElement = document.createElement('div');
            hintElement.classList.add('poem-hint');
            hintElement.innerHTML = `
                <h4>提示: ${hintPair.poemTitle}</h4>
                <p>${hintPair.poemAuthor}</p>
                <p>${hintPair.first} → ${hintPair.second}</p>
            `;

            // 添加到游戏屏幕
            gameScreen.appendChild(hintElement);

            // 定位提示框
            const containerRect = gameContainer.getBoundingClientRect();
            const screenRect = gameScreen.getBoundingClientRect();
            hintElement.style.left = `${containerRect.right - screenRect.left + 20}px`;
            hintElement.style.top = `${containerRect.top - screenRect.top}px`;

            // 3秒后移除高亮和提示
            setTimeout(() => {
                firstBall.classList.remove('hint-highlight');
                secondBall.classList.remove('hint-highlight');
                if (hintElement) {
                    hintElement.remove();
                    hintElement = null;
                }
            }, 3000);
        }
    }

    // 显示诗词信息
    function showPoemInfo(pair) {
        // 创建信息元素
        const infoElement = document.createElement('div');
        infoElement.classList.add('poem-info');
        infoElement.innerHTML = `
            <div class="poem-info-content">
                <h3>${pair.poemTitle}</h3>
                <p>${pair.poemAuthor} (${pair.dynasty})</p>
                <p>${pair.first} → ${pair.second}</p>
            </div>
        `;

        // 添加到游戏屏幕
        gameScreen.appendChild(infoElement);

        // 设置样式
        infoElement.style.position = 'fixed';
        infoElement.style.top = '50%';
        infoElement.style.left = '50%';
        infoElement.style.transform = 'translate(-50%, -50%)';
        infoElement.style.backgroundColor = 'rgba(255, 255, 255, 0.9)';
        infoElement.style.padding = '20px';
        infoElement.style.borderRadius = '10px';
        infoElement.style.boxShadow = '0 0 20px rgba(0, 0, 0, 0.2)';
        infoElement.style.zIndex = '1000';
        infoElement.style.textAlign = 'center';

        // 2秒后移除
        setTimeout(() => {
            infoElement.style.opacity = '0';
            infoElement.style.transition = 'opacity 0.5s ease';
            setTimeout(() => {
                if (infoElement.parentNode === gameScreen) {
                    gameScreen.removeChild(infoElement);
                }
            }, 500);
        }, 2000);
    }

    // 显示错误提示
    function showErrorMessage(firstVerse, secondVerse) {
        // 创建错误元素
        const errorElement = document.createElement('div');
        errorElement.classList.add('error-message');
        errorElement.textContent = `这两句不匹配: ${firstVerse} 和 ${secondVerse}`;

        // 添加到游戏屏幕
        gameScreen.appendChild(errorElement);

        // 设置样式
        errorElement.style.position = 'fixed';
        errorElement.style.top = '50%';
        errorElement.style.left = '50%';
        errorElement.style.transform = 'translate(-50%, -50%)';
        errorElement.style.backgroundColor = 'rgba(255, 99, 71, 0.9)';
        errorElement.style.color = 'white';
        errorElement.style.padding = '20px';
        errorElement.style.borderRadius = '10px';
        errorElement.style.boxShadow = '0 0 20px rgba(0, 0, 0, 0.2)';
        errorElement.style.zIndex = '1000';
        errorElement.style.textAlign = 'center';

        // 1.5秒后移除
        setTimeout(() => {
            errorElement.style.opacity = '0';
            errorElement.style.transition = 'opacity 0.5s ease';
            setTimeout(() => {
                if (errorElement.parentNode === gameScreen) {
                    gameScreen.removeChild(errorElement);
                }
            }, 500);
        }, 1500);
    }

    // 删除关卡完成提示对话框，改为控制台输出
    function showLevelCompleteMessage() {
        console.log(`关卡完成! 你已成功完成第 ${level-1} 关，得分: ${score}，准备进入第 ${level} 关...`);
    }

    // 检查关卡完成，确保小球全部消除后直接进入下一关卡
    function checkLevelCompletion() {
        // 确保totalPairs不为0
        if (totalPairs === 0) {
            console.error('总配对数为0，重新生成关卡');
            setTimeout(loadNextLevel, 1000);
            return;
        }

        if (completedPairs === totalPairs || gameContainer.children.length === 0) {
            console.log('关卡完成或小球全部消除!');
            // 增加等级
            level++;
            updateLevel();
            // 显示关卡完成提示
            showLevelCompleteMessage();
            // 检查是否达到最大关卡
            if (level > 10) {
                setTimeout(endGameWithSuccess, 2000);
            } else {
                // 加载下一关
                loadNextLevel();
            }
        }
    }

    // 加载下一关
    function loadNextLevel() {
        console.log('加载下一关:', level);
        // 重置游戏状态
        selectedBalls = [];
        completedPairs = 0;
        gameActive = true;
        updateLastActionTime();
        // 每关增加一次提示机会，但不超过3次
        if (hintCount < 3) {
            hintCount++;
            updateHintCount();
        }

        // 重置自动提示计时器
        startAutoHintTimer();

        // 清空游戏容器
        gameContainer.innerHTML = '';

        // 选择新的诗词
        selectPoems();
        console.log('已选择诗词数量:', currentPoems.length);
        console.log('生成的句子对数量:', currentPairs.length);

        if (currentPairs.length === 0) {
            console.error('没有生成句子对，请检查诗词数据');
            alert('未能生成游戏内容，请刷新页面重试');
            return;
        }

        // 生成新的小球
        generateBalls();
        console.log('已生成小球数量:', gameContainer.children.length);
    }

    // 结束游戏
    function endGameWithSuccess() {
        console.log('游戏胜利!');
        gameActive = false;
        // 停止自动提示计时器
        if (autoHintTimer) {
            clearInterval(autoHintTimer);
            autoHintTimer = null;
        }

        // 显示游戏结束屏幕
        gameScreen.classList.add('hidden');
        gameOverScreen.classList.remove('hidden');
        finalScoreElement.textContent = score;
        document.querySelector('.game-over-title').textContent = '恭喜你!';
        document.querySelector('.game-over-message').textContent = '你已成功完成所有10关!';

        // 显示游戏结束时回顾
        showGameOverReview();
    }

    // 结束游戏
    function endGame() {
        console.log('游戏结束');
        gameActive = false;
        // 停止自动提示计时器
        if (autoHintTimer) {
            clearInterval(autoHintTimer);
            autoHintTimer = null;
        }

        // 显示游戏结束屏幕
        gameScreen.classList.add('hidden');
        gameOverScreen.classList.remove('hidden');
        finalScoreElement.textContent = score;
        document.querySelector('.game-over-title').textContent = '游戏结束';
        document.querySelector('.game-over-message').textContent = '再接再厉!';

        // 显示游戏结束时回顾
        showGameOverReview();
    }

    // 初始化游戏
    init();
});