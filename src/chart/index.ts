// ECharts 按需引入：只註冊用到的圖表與元件，減少 bundle 大小
// 之後要加新圖表（例如折線圖 LineChart），記得在這裡 use 進來
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

export { echarts }
