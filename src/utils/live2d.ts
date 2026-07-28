import type { MotionInfo } from 'easy-live2d'

import { convertFileSrc } from '@tauri-apps/api/core'
import { readDir, readTextFile } from '@tauri-apps/plugin-fs'
import { Config, CubismSetting, Live2DSprite, Priority } from 'easy-live2d'
import { groupBy } from 'es-toolkit/compat'
import JSON5 from 'json5'
import { Application, Ticker } from 'pixi.js'

import type { ModelSize } from '@/composables/useModel'

import { i18n } from '@/locales'

import { join } from './path'

Config.MouseFollow = false

class Live2d {
  private app: Application | null = null
  private modelSize: ModelSize | null = null
  private resting = false
  private stretchTicker: ((ticker: Ticker) => void) | null = null
  public model: Live2DSprite | null = null

  constructor() { }

  private initApp() {
    if (this.app) return

    const view = document.getElementById('live2dCanvas') as HTMLCanvasElement

    this.app = new Application()

    return this.app.init({
      view,
      resizeTo: window,
      backgroundAlpha: 0,
      autoDensity: true,
      resolution: devicePixelRatio,
    })
  }

  public async load(path: string) {
    await this.initApp()

    this.destroy()

    const files = await readDir(path)

    const modelFile = files.find(file => file.name.endsWith('.model3.json'))

    if (!modelFile) {
      throw new Error(i18n.global.t('utils.live2d.hints.notFound'))
    }

    const modelPath = join(path, modelFile.name)

    const modelJSON = JSON5.parse(await readTextFile(modelPath))

    const modelSetting = new CubismSetting({
      modelJSON,
    })

    modelSetting.redirectPath(({ file }) => {
      return convertFileSrc(join(path, file))
    })

    this.model = new Live2DSprite({
      modelSetting,
      ticker: Ticker.shared,
    })

    this.app?.stage.addChild(this.model)

    await this.model.ready

    const { width, height } = this.model

    this.modelSize = { width, height }

    const motions = groupBy(this.model.getMotions(), 'group')
    const expressions = this.model.getExpressions()

    return {
      width,
      height,
      motions,
      expressions,
    }
  }

  public destroy() {
    this.stopStretch()

    if (!this.model) return

    this.model?.destroy()

    this.model = null
    this.modelSize = null
  }

  public resizeModel(modelSize: ModelSize) {
    this.modelSize = modelSize
    this.applyModelLayout()
  }

  private applyModelLayout(stretch = 0) {
    if (!this.model || !this.modelSize) return

    const { width, height } = this.modelSize

    const scaleX = innerWidth / width
    const scaleY = innerHeight / height
    const scale = Math.min(scaleX, scaleY)
    const restScaleX = this.resting ? 1.04 + stretch * 0.12 : 1
    const restScaleY = this.resting ? 0.84 + stretch * 0.08 : 1

    this.model.scale.set(scale * restScaleX, scale * restScaleY)
    this.model.x = innerWidth / 2
    this.model.y = innerHeight / 2 + (this.resting ? innerHeight * 0.075 : 0)
    this.model.anchor.set(0.5)
  }

  private stopStretch() {
    if (!this.stretchTicker) return

    Ticker.shared.remove(this.stretchTicker)
    this.stretchTicker = null
  }

  public setResting(resting: boolean) {
    this.resting = resting
    this.stopStretch()
    this.applyModelLayout()

    this.setParameterValue('ParamEyeLOpen', resting ? 0.28 : 1)
    this.setParameterValue('ParamEyeROpen', resting ? 0.28 : 1)
    this.setParameterValue('ParamAngleY', resting ? -12 : 0)
    this.setParameterValue('ParamBodyAngleY', resting ? -8 : 0)
    this.setParameterValue('CatParamLeftHandDown', resting)
    this.setParameterValue('ParamMouseLeftDown', resting)
  }

  public playStretch() {
    if (!this.resting || !this.model) return

    this.stopStretch()

    let elapsed = 0

    this.stretchTicker = (ticker) => {
      elapsed += ticker.deltaMS

      const progress = Math.min(1, elapsed / 1_800)
      const stretch = Math.sin(progress * Math.PI)

      this.applyModelLayout(stretch)
      this.setParameterValue('ParamAngleY', -12 + stretch * 12)
      this.setParameterValue('ParamBodyAngleZ', Math.sin(progress * Math.PI * 2) * 4)
      this.setParameterValue('ParamEyeLOpen', 0.28 + stretch * 0.72)
      this.setParameterValue('ParamEyeROpen', 0.28 + stretch * 0.72)

      if (progress < 1) return

      this.stopStretch()
      this.applyModelLayout()
      this.setParameterValue('ParamAngleY', -12)
      this.setParameterValue('ParamBodyAngleZ', 0)
      this.setParameterValue('ParamEyeLOpen', 0.28)
      this.setParameterValue('ParamEyeROpen', 0.28)
    }

    Ticker.shared.add(this.stretchTicker)
  }

  public startMotion(motion: MotionInfo) {
    return this.model?.startMotion({
      ...motion,
      priority: Priority.Normal,
    })
  }

  public setExpression(index: number) {
    return this.model?.setExpression({ index })
  }

  public getParameterValueRange(id: string) {
    return this.model?.getParameterValueRangeById(id)
  }

  public setParameterValue(id: string, value: number | boolean) {
    return this.model?.setParameterValueById(id, Number(value))
  }

  public setMotionSoundEnabled(enabled: boolean) {
    Config.MotionSound = enabled
  }

  public setMaxFPS(fps: number) {
    Ticker.shared.maxFPS = fps
  }
}

const live2d = new Live2d()

export default live2d
