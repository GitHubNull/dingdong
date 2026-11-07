# Swing布局管理器组件

这是一套模仿Java Swing布局管理器的Vue组件，提供了8种常用的布局方式。

## 组件列表

### 1. BorderLayout - 边框布局
模仿Java Swing的BorderLayout，将容器分为5个区域：North、South、East、West、Center。

```vue
<template>
  <BorderLayout height="400px" :hgap="10" :vgap="10">
    <template #north>
      <div class="bg-blue-100 p-4">北区域 - 工具栏</div>
    </template>
    <template #west>
      <div class="bg-green-100 p-4">西区域 - 侧边栏</div>
    </template>
    <template #center>
      <div class="bg-gray-100 p-4">中心区域 - 主内容</div>
    </template>
    <template #east>
      <div class="bg-yellow-100 p-4">东区域 - 属性面板</div>
    </template>
    <template #south>
      <div class="bg-red-100 p-4">南区域 - 状态栏</div>
    </template>
  </BorderLayout>
</template>
```

**适用场景：** 典型的应用程序界面，如IDE、文档编辑器等。

### 2. BoxLayout - 盒子布局
模仿Java Swing的BoxLayout，支持水平或垂直的线性布局。

```vue
<template>
  <BoxLayout axis="y" :gap="10" main-align="center" cross-align="stretch">
    <div class="bg-blue-100 p-4">项目1</div>
    <div class="bg-green-100 p-4">项目2</div>
    <div class="bg-yellow-100 p-4">项目3</div>
  </BoxLayout>
</template>
```

**适用场景：** 按钮组、菜单栏、工具栏等线性排列的组件。

### 3. CardLayout - 卡片布局
模仿Java Swing的CardLayout，类似于标签页，一次只显示一个组件。

```vue
<template>
  <CardLayout 
    :cards="cards" 
    initial-card="card1"
    transition="fade"
    @card-change="onCardChange"
  >
    <template #card1>
      <div class="p-4">卡片1内容</div>
    </template>
    <template #card2>
      <div class="p-4">卡片2内容</div>
    </template>
    <template #card3>
      <div class="p-4">卡片3内容</div>
    </template>
  </CardLayout>
</template>

<script setup>
const cards = [
  { name: 'card1', title: '首页', icon: 'fas fa-home' },
  { name: 'card2', title: '设置', icon: 'fas fa-cog' },
  { name: 'card3', title: '关于', icon: 'fas fa-info' }
]
</script>
```

**适用场景：** 标签页界面、向导步骤、单页应用的路由视图。

### 4. FlowLayout - 流式布局
模仿Java Swing的FlowLayout，组件从左到右流式排列，自动换行。

```vue
<template>
  <FlowLayout align="center" :hgap="10" :vgap="5">
    <button class="px-4 py-2 bg-blue-500 text-white rounded">按钮1</button>
    <button class="px-4 py-2 bg-green-500 text-white rounded">按钮2</button>
    <button class="px-4 py-2 bg-red-500 text-white rounded">按钮3</button>
    <button class="px-4 py-2 bg-yellow-500 text-white rounded">按钮4</button>
  </FlowLayout>
</template>
```

**适用场景：** 标签云、按钮组、工具栏按钮等需要自动换行的场景。

### 5. GridLayout - 网格布局
模仿Java Swing的GridLayout，将容器分为规则的网格。

```vue
<template>
  <GridLayout :rows="3" :cols="2" :hgap="10" :vgap="10">
    <div class="bg-gray-100 p-4 text-center">格子1</div>
    <div class="bg-gray-200 p-4 text-center">格子2</div>
    <div class="bg-gray-300 p-4 text-center">格子3</div>
    <div class="bg-gray-400 p-4 text-center">格子4</div>
    <div class="bg-gray-500 p-4 text-center">格子5</div>
    <div class="bg-gray-600 p-4 text-center">格子6</div>
  </GridLayout>
</template>
```

**适用场景：** 计算器界面、图标网格、仪表板等规则排列的场景。

### 6. GridBagLayout - 网格包布局
模仿Java Swing的GridBagLayout，提供灵活的网格布局，支持跨行跨列。

```vue
<template>
  <GridBagLayout :items="items" height="300px" />
</template>

<script setup>
const items = [
  {
    name: 'button1',
    content: '按钮1',
    constraints: { gridx: 0, gridy: 0, gridwidth: 2, fill: 'horizontal' }
  },
  {
    name: 'button2', 
    content: '按钮2',
    constraints: { gridx: 0, gridy: 1, fill: 'both', weightx: 1, weighty: 1 }
  },
  {
    name: 'button3',
    content: '按钮3', 
    constraints: { gridx: 1, gridy: 1, fill: 'vertical' }
  }
]
</script>
```

**适用场景：** 复杂的表单布局、不规则的组件排列。

### 7. GroupLayout - 分组布局
模仿Java Swing的GroupLayout，通过水平和垂直分组来精确控制布局。

```vue
<template>
  <GroupLayout 
    :horizontal-group="horizontalGroup"
    :vertical-group="verticalGroup"
    height="200px"
  >
    <template #label1><label>姓名:</label></template>
    <template #input1><input type="text" class="border p-2" /></template>
    <template #label2><label>邮箱:</label></template>
    <template #input2><input type="email" class="border p-2" /></template>
  </GroupLayout>
</template>

<script setup>
const horizontalGroup = {
  id: 'main-h',
  type: 'sequential',
  items: [
    { id: 'labels', name: 'label1' },
    { id: 'inputs', name: 'input1' }
  ]
}

const verticalGroup = {
  id: 'main-v', 
  type: 'sequential',
  items: [
    { id: 'row1', name: 'label1' },
    { id: 'row2', name: 'input1' }
  ]
}
</script>
```

**适用场景：** 精确的表单布局、对话框界面。

### 8. SpringLayout - 弹簧布局
模仿Java Swing的SpringLayout，通过约束关系来定位组件。

```vue
<template>
  <SpringLayout 
    :items="items"
    :constraints="constraints"
    height="300px"
    width="400px"
  >
    <template #button1>
      <button class="px-4 py-2 bg-blue-500 text-white rounded">按钮1</button>
    </template>
    <template #button2>
      <button class="px-4 py-2 bg-green-500 text-white rounded">按钮2</button>
    </template>
  </SpringLayout>
</template>

<script setup>
const items = [
  { id: 'button1', name: 'button1', x: 50, y: 50 },
  { id: 'button2', name: 'button2' }
]

const constraints = [
  {
    sourceId: 'button2',
    sourceEdge: 'west',
    targetId: 'button1', 
    targetEdge: 'east',
    distance: 20
  }
]
</script>
```

**适用场景：** 需要精确控制组件相对位置的复杂布局。

## 在项目中的应用

### 重构ResizableFiveRegionLayout
使用BorderLayout来简化五区域布局：

```vue
<template>
  <BorderLayout height="100vh" :hgap="8" :vgap="8">
    <template #north>
      <ToolbarPanel />
    </template>
    <template #west>
      <RequestListPanel />
    </template>
    <template #center>
      <ContentPanel />
    </template>
    <template #east>
      <ToolsPanel />
    </template>
    <template #south>
      <StatusPanel />
    </template>
  </BorderLayout>
</template>
```

### 工具栏按钮布局
使用FlowLayout排列工具栏按钮：

```vue
<template>
  <FlowLayout align="left" :gap="8" padding="8px">
    <GButton variant="primary">开始代理</GButton>
    <GButton variant="secondary">清空记录</GButton>
    <GButton variant="secondary">导出数据</GButton>
  </FlowLayout>
</template>
```

### 设置对话框
使用GridBagLayout创建复杂的设置界面：

```vue
<template>
  <GridBagLayout :items="settingsItems" />
</template>

<script setup>
const settingsItems = [
  {
    name: 'proxy-label',
    content: '代理设置',
    constraints: { gridx: 0, gridy: 0, gridwidth: 2, fill: 'horizontal' }
  },
  {
    name: 'port-label',
    content: '端口:',
    constraints: { gridx: 0, gridy: 1, anchor: 'west' }
  },
  {
    name: 'port-input',
    component: 'GInput',
    constraints: { gridx: 1, gridy: 1, fill: 'horizontal', weightx: 1 }
  }
  // ... 更多设置项
]
</script>
```

## 最佳实践

1. **选择合适的布局**：
   - 简单线性排列用BoxLayout或FlowLayout
   - 传统应用界面用BorderLayout
   - 规则网格用GridLayout
   - 复杂表单用GridBagLayout或GroupLayout
   - 标签页界面用CardLayout
   - 精确定位用SpringLayout

2. **组合使用**：
   - 可以嵌套使用不同的布局组件
   - 每个区域内部可以使用不同的布局策略

3. **响应式设计**：
   - 利用flex和grid的响应式特性
   - 合理设置权重和填充属性

4. **性能考虑**：
   - SpringLayout计算复杂，避免在大型列表中使用
   - CardLayout适合内容较重的标签页切换

这套布局组件提供了与Java Swing类似的布局能力，同时利用了现代Web技术的优势，可以大大简化复杂界面的布局工作。