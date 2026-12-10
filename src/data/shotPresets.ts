// 镜头表桥段模板：用户只写一句大白话，平台据此拆成可直接出片的镜头行。
// 模板中的 {subject} {scene} {detail} {weather} {mood} {story} 由 shotGenerator 填充。

export interface ShotPresetStep {
  name: string
  seconds: number
  action: string
  camera: string
  transition: string
}

export interface ShotPresetPicks {
  scene?: string[]
  composition?: string[]
  lightcolor?: string[]
  camera?: string[]
}

export interface ShotPreset {
  id: string
  name: string
  summary: string
  /** 用于根据故事自动推荐桥段 */
  keywords: string[]
  /** 素材库条目名，生成时转成级联路径写入锁定区 */
  picks: ShotPresetPicks
  steps: ShotPresetStep[]
}

export const shotPresets: ShotPreset[] = [
  {
    id: 'push-door',
    name: '推门见景',
    summary: '环境空镜 → 推门 → 情绪特写 → 全景揭示，最常用的一句式开场',
    keywords: ['推门', '开门', '院门', '进门', '归来', '看见', '发现', '望见', '梅', '雪', '庭院', '推开'],
    picks: { scene: ['古镇古建'], composition: ['全景', '居中对称'], lightcolor: ['月光', '冷调光线'], camera: ['缓慢平稳运镜', '推镜（推近）'] },
    steps: [
      {
        name: '空镜交代环境',
        seconds: 3,
        action: '{scene}空镜，{weather}，画面中暂无人物，交代建筑轮廓与光线方向；故事背景：{story}',
        camera: '大远景，正面平视，机位固定',
        transition: '末帧保持门户关闭、画面静止，供 S02 从同一机位接续',
      },
      {
        name: '推门入画',
        seconds: 4,
        action: '{subject}自画面左侧入画，缓步走向门户，双手抬起缓缓推开，重心由后脚移到前脚，衣摆与发丝轻微摆动',
        camera: '全身中景，背面平视，镜头缓慢前推',
        transition: '末帧门半开、双手仍扶在门上，供 S03 接续',
      },
      {
        name: '门前停顿',
        seconds: 3,
        action: '{subject}在门前停住，{mood}，视线缓缓落在{detail}上，肩线放松，呼吸轻微可见',
        camera: '半身近景，侧前方 45 度，侧逆光',
        transition: '末帧保持侧脸与视线方向，供 S04 顺着视线切出',
      },
      {
        name: '视线揭示',
        seconds: 4,
        action: '{scene}全景，{detail}占据画面主体，{subject}位于画面中央偏下，{mood}，{weather}持续',
        camera: '全景，正面平视，镜头缓慢拉远',
        transition: '收势，画面渐暗或淡出',
      },
    ],
  },
  {
    id: 'first-meet',
    name: '长街初遇',
    summary: '人流空镜 → 相向而行 → 擦肩对视 → 各自走远',
    keywords: ['相遇', '初遇', '遇见', '擦肩', '长街', '市集', '桥上', '撞见', '碰见'],
    picks: { scene: ['古镇古建', '伞扇器物'], composition: ['中景', '三分法'], lightcolor: ['晨昏柔光', '软光'], camera: ['固定机位镜头', '移镜'] },
    steps: [
      {
        name: '街景空镜',
        seconds: 3,
        action: '{scene}，{weather}，路人稀少，交代街道纵深与两侧建筑；故事背景：{story}',
        camera: '大远景，平视，机位固定',
        transition: '末帧保留街道中央的空白位置，供 S02 人物入画',
      },
      {
        name: '相向而行',
        seconds: 4,
        action: '{subject}自画面左侧缓步走入，另一人自画面右侧入画，两人沿同一条轴线相向而行，步速平稳',
        camera: '全身中景，侧面平视，镜头横向平移跟随',
        transition: '末帧两人即将交错、间距半步，供 S03 接续',
      },
      {
        name: '擦肩对视',
        seconds: 3,
        action: '两人擦肩时同时放缓脚步、侧头对视，{mood}，衣袖与发丝因转身带出轻微弧度',
        camera: '半身近景，过肩镜头，浅景深',
        transition: '末帧保持两人侧脸相对的构图，供 S04 接续',
      },
      {
        name: '各自走远',
        seconds: 4,
        action: '两人继续朝相反方向缓步走远，{subject}在画面中渐小，{weather}持续，街道重归安静',
        camera: '全景，背面平视，镜头缓慢拉远',
        transition: '收势，画面淡出',
      },
    ],
  },
  {
    id: 'look-back',
    name: '回眸一瞬',
    summary: '背影 → 听见呼唤 → 缓慢回眸 → 定格特写',
    keywords: ['回眸', '回头', '转身', '凝望', '望向', '听见', '呼唤', '一瞬'],
    picks: { composition: ['近景', '浅景深'], lightcolor: ['侧逆光', '轮廓光'], camera: ['缓慢平稳运镜', '固定机位镜头'] },
    steps: [
      {
        name: '背影起势',
        seconds: 3,
        action: '{subject}背对镜头立于{scene}，{weather}，肩线放松，衣摆轻微浮动；故事背景：{story}',
        camera: '全身中景，背面平视，机位固定',
        transition: '末帧保持静止背影，供 S02 从静止启动',
      },
      {
        name: '肩部微动',
        seconds: 2,
        action: '{subject}似听见声响，肩颈先轻微一顿，重心微移至左脚，头部尚未转动',
        camera: '半身近景，背面侧 30 度，缓慢推近',
        transition: '末帧头部仍保持侧背角度，供 S03 完成转身',
      },
      {
        name: '缓慢回眸',
        seconds: 4,
        action: '以颈椎带动头部缓缓转向镜头，下颌微收，{mood}，视线最终落在镜头略上方，发丝随转动轻微扬起',
        camera: '面部近景，正面平视，侧逆光，镜头极缓推近',
        transition: '末帧眼神定住、表情不垮，供 S04 定格',
      },
      {
        name: '定格特写',
        seconds: 3,
        action: '保持上一镜的眼神与表情，{weather}在背景中缓慢变化，{detail}作为虚化背景出现',
        camera: '面部特写，浅景深，机位固定',
        transition: '收势，画面渐暗',
      },
    ],
  },
  {
    id: 'draw-sword',
    name: '拔剑出鞘',
    summary: '对峙全景 → 手部特写 → 出鞘瞬间 → 收势定格',
    keywords: ['拔剑', '出鞘', '剑', '决斗', '对峙', '武', '打斗', '刀', '亮兵', '迎战'],
    picks: { scene: ['武器兵器'], composition: ['特写', '对角线构图'], lightcolor: ['硬光', '冷调光线'], camera: ['急推 / 急拉', '慢动作'] },
    steps: [
      {
        name: '对峙全景',
        seconds: 3,
        action: '{scene}中两道身影相隔数步静立，{subject}位于画面左侧，{weather}，空气凝滞；故事背景：{story}',
        camera: '大远景，平视，机位固定',
        transition: '末帧保持双方静止、距离不变，供 S02 切手部',
      },
      {
        name: '握柄特写',
        seconds: 2,
        action: '{subject}右手缓缓搭上剑柄，指节逐节收紧，拇指抵住护手，袖口随动作垂落',
        camera: '手部大特写，侧面平视，浅景深',
        transition: '末帧手指完全握实但剑未动，供 S03 接续发力',
      },
      {
        name: '出鞘瞬间',
        seconds: 3,
        action: '手腕短促外旋，剑身沿鞘口斜向抽出，重心下沉前压，衣摆与尘土被带起，{mood}',
        camera: '半身中景，斜侧 45 度，急推后转慢动作',
        transition: '末帧剑尖停在斜上方、身体保持弓步，供 S04 定格',
      },
      {
        name: '收势定格',
        seconds: 3,
        action: '保持弓步与剑尖方向不动，{weather}持续，{detail}在画面深处若隐若现',
        camera: '全身全景，低角度仰视，机位固定',
        transition: '收势，硬切或淡出',
      },
    ],
  },
  {
    id: 'turn-away',
    name: '转身离去',
    summary: '静止中景 → 起势转身 → 背影走远 → 远景收势',
    keywords: ['离去', '离开', '走远', '告别', '背影', '远去', '转身', '辞别', '走开'],
    picks: { scene: ['古镇古建'], composition: ['背面角度', '大远景 / 远景'], lightcolor: ['金色时刻', '暖调光线'], camera: ['拉镜（拉远）', '缓慢平稳运镜'] },
    steps: [
      {
        name: '静止中景',
        seconds: 3,
        action: '{subject}立于{scene}中央，{mood}，{weather}，双手自然垂落；故事背景：{story}',
        camera: '全身中景，正面平视，机位固定',
        transition: '末帧保持正面站姿，供 S02 起势',
      },
      {
        name: '起势转身',
        seconds: 3,
        action: '以左脚为轴，重心由双脚均分转为落在前脚，肩线先转、头部随后，缓慢完成 180 度转身',
        camera: '半身中景，正面平视，镜头轻微环绕',
        transition: '末帧完全背对镜头、第一步尚未迈出，供 S03 接续',
      },
      {
        name: '背影走远',
        seconds: 4,
        action: '沿{scene}的纵深缓步向画面深处走远，步幅稳定不回头，衣摆随步伐规律摆动',
        camera: '全身全景，背面平视，镜头缓慢跟移',
        transition: '末帧人影位于画面中轴、仍在行进，供 S04 拉远',
      },
      {
        name: '远景收势',
        seconds: 4,
        action: '{subject}在远景中渐小，{detail}与{scene}占据画面主体，{weather}持续',
        camera: '大远景，平视，镜头持续拉远',
        transition: '收势，画面淡出',
      },
    ],
  },
  {
    id: 'tears',
    name: '无声落泪',
    summary: '静坐中景 → 眼神近景 → 泪落特写 → 抬手收势',
    keywords: ['泪', '哭', '悲', '伤心', '难过', '怅然', '哽咽', '落泪', '红了眼'],
    picks: { scene: ['室内家居'], composition: ['特写', '浅景深'], lightcolor: ['窗光', '软光'], camera: ['固定机位镜头', '推镜（推近）'] },
    steps: [
      {
        name: '静坐中景',
        seconds: 3,
        action: '{subject}静坐于{scene}，{weather}，双手置于膝上，肩线微垂；故事背景：{story}',
        camera: '半身中景，正面平视，机位固定',
        transition: '末帧保持低头姿态，供 S02 推近',
      },
      {
        name: '眼神渐近',
        seconds: 3,
        action: '眼睫微颤后缓缓抬眼，{mood}，视线失焦又重新聚拢，呼吸轻微',
        camera: '面部近景，正面平视，镜头极缓推近',
        transition: '末帧眼眶泛红但泪未落，供 S03 接续',
      },
      {
        name: '泪落特写',
        seconds: 3,
        action: '一滴泪自下睑滑过面颊，{subject}不抬手、不出声，下颌微收紧，{detail}在虚化背景中',
        camera: '眼部与面颊大特写，侧面 45 度，浅景深',
        transition: '末帧泪痕停在颌线，供 S04 接续',
      },
      {
        name: '抬手收势',
        seconds: 3,
        action: '指尖缓慢抬至眼下轻拭，随即收回膝上，重新垂眼，{weather}持续',
        camera: '半身近景，正面平视，机位固定',
        transition: '收势，画面渐暗',
      },
    ],
  },
  {
    id: 'chase',
    name: '长街追逐',
    summary: '街口起跑 → 侧向跟拍 → 拐角急停 → 远景收势',
    keywords: ['追', '逃', '奔', '骑马', '策马', '疾行', '赶路', '奔跑', '飞奔'],
    picks: { scene: ['古镇古建'], composition: ['中景', '对角线构图'], lightcolor: ['自然光', '硬光'], camera: ['跟镜', '手持跟拍', '快速运动运镜'] },
    steps: [
      {
        name: '街口起跑',
        seconds: 3,
        action: '{subject}自{scene}街口冲出，重心前压、双臂摆动，{weather}被带起；故事背景：{story}',
        camera: '全身中景，正面平视，机位固定后起跟',
        transition: '末帧身体仍在加速、脚步未收，供 S02 接续',
      },
      {
        name: '侧向跟拍',
        seconds: 4,
        action: '沿街侧向疾行，衣摆与发丝向后扬起，脚下尘土与{weather}形成动态拖影，速度保持稳定',
        camera: '全身中景，侧面平行跟拍，背景流动',
        transition: '末帧前方出现拐角、身体开始侧倾，供 S03 接续',
      },
      {
        name: '拐角急停',
        seconds: 3,
        action: '在拐角处前脚撑地急停，重心后坐，肩线随惯性前摆后回正，{mood}',
        camera: '半身中景，斜侧 45 度，急推后定机',
        transition: '末帧保持侧倾回正的姿态，供 S04 拉远',
      },
      {
        name: '远景收势',
        seconds: 3,
        action: '{scene}恢复空阔，{subject}停在画面一侧，{detail}在远处出现，{weather}持续',
        camera: '大远景，平视，镜头缓慢拉远',
        transition: '收势，硬切或淡出',
      },
    ],
  },
  {
    id: 'dialogue',
    name: '对坐倾谈',
    summary: '室内全景 → 过肩发问 → 过肩应答 → 双人定格',
    keywords: ['对话', '交谈', '对坐', '斟茶', '说话', '问', '答', '商议', '闲谈', '茶'],
    picks: { scene: ['室内家居', '茶具酒具'], composition: ['过肩镜头', '中景'], lightcolor: ['窗光', '柔和色彩'], camera: ['固定机位镜头', '摇镜'] },
    steps: [
      {
        name: '室内全景',
        seconds: 3,
        action: '{scene}内两人隔案对坐，{weather}自窗侧进入，案上有茶具；故事背景：{story}',
        camera: '全景，正面平视，机位固定',
        transition: '末帧保持双人对称构图，供 S02 切过肩',
      },
      {
        name: '过肩发问',
        seconds: 4,
        action: '{subject}略微前倾，抬眼看向对面，唇形轻启似在发问，双手交叠置于案上',
        camera: '半身中景，过肩镜头，浅景深',
        transition: '末帧保持视线落在对面，供 S03 反打',
      },
      {
        name: '过肩应答',
        seconds: 4,
        action: '对面人物微微点头后开口，{mood}，手部轻抬作示意，{detail}作为谈话内容在画面外被提及',
        camera: '半身中景，反打过肩镜头，浅景深',
        transition: '末帧保持两人视线相接，供 S04 回到双人',
      },
      {
        name: '双人定格',
        seconds: 3,
        action: '话音落下，两人各自收回视线，{weather}持续，室内重归安静',
        camera: '全景，正面平视，机位固定',
        transition: '收势，画面淡出',
      },
    ],
  },
  {
    id: 'dress-up',
    name: '对镜梳妆',
    summary: '妆台空镜 → 落座 → 上妆特写 → 镜中亮相',
    keywords: ['梳妆', '妆', '镜', '更衣', '穿衣', '戴冠', '上妆', '描眉', '簪', '梳发'],
    picks: {
      scene: ['室内家居', '首饰配饰'],
      composition: ['镜面反射视角', '近景'],
      lightcolor: ['晨昏柔光', '软光'],
      camera: ['推镜（推近）', '缓慢平稳运镜'],
    },
    steps: [
      {
        name: '妆台空镜',
        seconds: 3,
        action: '{scene}内妆台静置铜镜、梳篦与首饰，{weather}自窗侧斜入；故事背景：{story}',
        camera: '中景，斜侧 45 度，机位固定',
        transition: '末帧保持空座，供 S02 人物入画',
      },
      {
        name: '落座镜前',
        seconds: 3,
        action: '{subject}自画面右侧入画，在镜前缓缓落座，双手理顺衣襟与发丝，肩线放松',
        camera: '半身中景，侧后方，镜头缓慢推近',
        transition: '末帧坐姿稳定、手仍停在发侧，供 S03 接续',
      },
      {
        name: '上妆特写',
        seconds: 4,
        action: '指尖拈起饰物缓步抬至鬓边，动作轻缓，眼神落在镜中自己，{mood}',
        camera: '手部与面部近景，镜面反射视角，浅景深',
        transition: '末帧饰物刚固定、手尚未收回，供 S04 亮相',
      },
      {
        name: '镜中亮相',
        seconds: 4,
        action: '镜中映出{subject}完整妆容与服饰，{detail}作为背景细节，{weather}持续',
        camera: '半身近景，正面平视，镜头极缓推近',
        transition: '收势，画面渐暗',
      },
    ],
  },
  {
    id: 'lantern',
    name: '提灯夜行',
    summary: '夜色空镜 → 灯入画 → 侧跟行走 → 光源远去',
    keywords: ['灯', '夜', '提灯', '灯笼', '夜行', '月', '烛', '掌灯'],
    picks: { scene: ['灯具烛台', '古镇古建'], composition: ['中景', '引导线'], lightcolor: ['火光 / 烛光', '夜晚暗光'], camera: ['手持跟拍', '跟镜'] },
    steps: [
      {
        name: '夜色空镜',
        seconds: 3,
        action: '{scene}沉入夜色，{weather}，仅余远处一点暖光轮廓；故事背景：{story}',
        camera: '大远景，平视，机位固定',
        transition: '末帧保持暗部与光路，供 S02 光源入画',
      },
      {
        name: '灯光入画',
        seconds: 3,
        action: '一盏灯自画面左侧缓缓移入，{subject}手提灯盏随之显形，暖光只照亮手部与下颌',
        camera: '半身中景，正面平视，镜头缓慢后移',
        transition: '末帧灯光稳定、脚步将起，供 S03 接续',
      },
      {
        name: '侧跟夜行',
        seconds: 4,
        action: '沿{scene}缓步前行，灯焰随步伐轻微晃动，光斑在墙面与地面移动，衣摆没入暗部',
        camera: '全身中景，侧面平行跟拍，轻微手持感',
        transition: '末帧保持匀速行进，供 S04 拉远',
      },
      {
        name: '光源远去',
        seconds: 4,
        action: '{subject}与灯火一同向画面深处远去，{detail}在暗处隐约可见，{weather}持续',
        camera: '大远景，背面平视，机位固定',
        transition: '收势，画面渐暗至黑',
      },
    ],
  },
  {
    id: 'reveal',
    name: '人物登场',
    summary: '遮挡前景 → 掀帘 / 揭面 → 面部亮相 → 全身定格',
    keywords: ['登场', '亮相', '出场', '揭面', '掀帘', '掀盖头', '现身', '出现', '露面'],
    picks: { scene: ['屏风帷幔'], composition: ['框架构图', '近景'], lightcolor: ['轮廓光', '侧逆光'], camera: ['推镜（推近）', '缓慢平稳运镜'] },
    steps: [
      {
        name: '遮挡前景',
        seconds: 3,
        action: '{scene}前垂落帘幕或屏风，只透出人物轮廓与{weather}，面貌不可见；故事背景：{story}',
        camera: '中景，正面平视，框架构图，机位固定',
        transition: '末帧帘幕静止、轮廓不动，供 S02 起势',
      },
      {
        name: '掀帘起势',
        seconds: 3,
        action: '{subject}一只手自内侧缓缓抬起帘角，帘布沿斜线被撑开，光线逐步进入画面',
        camera: '手部与帘幕近景，斜侧 45 度，缓慢推近',
        transition: '末帧帘角停在半掀状态，供 S03 亮相',
      },
      {
        name: '面部亮相',
        seconds: 4,
        action: '帘幕完全掀起，{subject}抬眼正视前方，{mood}，{detail}在背景中虚化',
        camera: '面部近景，正面平视，轮廓光，极缓推近',
        transition: '末帧保持正视眼神，供 S04 拉出全身',
      },
      {
        name: '全身定格',
        seconds: 3,
        action: '{subject}完整身形与服饰在{scene}中定住，{weather}持续，不换装、不改姿态',
        camera: '全身全景，正面平视，镜头缓慢拉远',
        transition: '收势，硬切下一场',
      },
    ],
  },
  {
    id: 'farewell',
    name: '城门送别',
    summary: '城门远景 → 相对而立 → 递物 / 拱手 → 目送远去',
    keywords: ['送别', '离别', '辞行', '城门', '渡口', '远行', '告别', '分道', '相送'],
    picks: { scene: ['古镇古建'], composition: ['大远景 / 远景', '三分法'], lightcolor: ['金色时刻', '暖调光线'], camera: ['拉镜（拉远）', '缓慢平稳运镜'] },
    steps: [
      {
        name: '城门远景',
        seconds: 3,
        action: '{scene}外城门与长道，{weather}，行人稀少，交代分离的距离感；故事背景：{story}',
        camera: '大远景，平视，机位固定',
        transition: '末帧保持空阔长道，供 S02 人物入位',
      },
      {
        name: '相对而立',
        seconds: 4,
        action: '{subject}与另一人相对立于城门下，相隔一步，{mood}，双手在身前交握',
        camera: '全身中景，侧面平视，机位固定',
        transition: '末帧保持相对站姿，供 S03 接续手部动作',
      },
      {
        name: '递物拱手',
        seconds: 3,
        action: '一人双手将{detail}递出，另一人接过并缓缓拱手，动作克制，衣袖随抬手垂落',
        camera: '手部与半身近景，斜侧 45 度，浅景深',
        transition: '末帧双手收回、身体开始转向，供 S04 目送',
      },
      {
        name: '目送远去',
        seconds: 4,
        action: '一人沿长道向画面深处走远，{subject}留在原地目送，{weather}持续，人影渐小',
        camera: '大远景，背面平视，镜头缓慢拉远',
        transition: '收势，画面淡出',
      },
    ],
  },
  {
    id: 'free-action',
    name: '自由动作',
    summary: '按你写的动作顺序拆成环境 → 入画 → 动作 → 结果四镜，适合动物、器物等没有固定桥段的场景',
    keywords: [],
    picks: {
      composition: ['中景', '横版 16:9'],
      lightcolor: ['自然光'],
      camera: ['固定机位镜头', '缓慢平稳运镜'],
    },
    steps: [
      {
        name: '环境空镜',
        seconds: 3,
        action: '{scene}空镜，{weather}，交代主体即将出现的位置与光线方向；故事背景：{story}',
        camera: '大远景，平视，机位固定',
        transition: '末帧保持环境静止，供 S02 主体入画',
      },
      {
        name: '主体入画',
        seconds: 3,
        action: '{subject}自画面一侧进入，移动至{scene}中央，体态自然、动作连贯；故事背景：{story}',
        camera: '主体中景，侧面平视，镜头轻微跟随',
        transition: '末帧主体到位、下一步动作将起，供 S03 接续',
      },
      {
        name: '关键动作',
        seconds: 4,
        action: '{detail}；动作连贯不跳帧，{mood}，{weather}持续',
        camera: '主体近景，斜侧 45 度，跟随主体运动',
        transition: '末帧保持动作完成瞬间，供 S04 收势',
      },
      {
        name: '结果定格',
        seconds: 4,
        action: '动作完成后的短暂停顿，{subject}位于画面主体位置，结果清晰可见，{weather}持续',
        camera: '主体全景，正面平视，镜头缓慢拉远',
        transition: '收势，画面淡出',
      },
    ],
  },
]

export const findPreset = (id: string): ShotPreset | undefined => shotPresets.find((item) => item.id === id)

/** 按故事关键词给桥段打分；无命中时用通用桥段，避免硬套「推门见景」 */
export const recommendPreset = (story: string): ShotPreset => {
  let best: ShotPreset | undefined
  let bestScore = 0
  for (const preset of shotPresets) {
    const score = preset.keywords.reduce((sum, word) => sum + (story.includes(word) ? 1 : 0), 0)
    if (score > bestScore) {
      best = preset
      bestScore = score
    }
  }
  return best ?? findPreset('free-action') ?? shotPresets[0]
}
