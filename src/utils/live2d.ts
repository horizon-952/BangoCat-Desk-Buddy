import type { MotionInfo } from 'easy-live2d'

import { convertFileSrc } from '@tauri-apps/api/core'
import { exists, readDir, readTextFile } from '@tauri-apps/plugin-fs'
import { Config, CubismSetting, Live2DSprite, Priority } from 'easy-live2d'
import { groupBy } from 'es-toolkit/compat'
import JSON5 from 'json5'
import { Application, Ticker } from 'pixi.js'

import type { ModelSize } from '@/composables/useModel'

import { i18n } from '@/locales'

import { join } from './path'

Config.MouseFollow = false

interface InternalTextureInfo {
  id: WebGLTexture
}

interface InternalLive2DModel {
  bindTexture: (index: number, texture: WebGLTexture) => void
}

interface InternalTextureLoader {
  createTextureFromPngFile: (
    fileName: string,
    usePremultiply: boolean,
    callback: (texture: InternalTextureInfo) => void,
  ) => void
}

interface InternalLive2DSprite {
  _model: InternalLive2DModel | null
  _textureLoader: InternalTextureLoader | null
}

class Live2d {
  private app: Application | null = null
  private modelSize: ModelSize | null = null
  private resting = false
  private maintenanceTicker: ((ticker: Ticker) => void) | null = null
  private maintenanceActive = false
  private maintenanceTexturePath: string | null = null
  private normalTexturePath: string | null = null
  private textureSwapVersion = 0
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

    this.normalTexturePath = modelSetting.redirPath.Textures[0] ?? null
    const maintenanceTexture = join(
      path,
      'demomodel.1024',
      'texture_00_maintenance.png',
    )
    this.maintenanceTexturePath = await exists(maintenanceTexture)
      ? convertFileSrc(maintenanceTexture)
      : null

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
    this.stopMaintenance(false)

    if (!this.model) return

    this.model?.destroy()

    this.model = null
    this.modelSize = null
    this.normalTexturePath = null
    this.maintenanceTexturePath = null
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

  private swapMaintenanceTexture(active: boolean) {
    this.maintenanceActive = active
    const path = active ? this.maintenanceTexturePath : this.normalTexturePath
    if (!path || !this.model) return

    const internal = this.model as unknown as InternalLive2DSprite
    const loader = internal._textureLoader
    const model = internal._model
    if (!loader || !model) return

    const version = ++this.textureSwapVersion
    loader.createTextureFromPngFile(path, true, (texture) => {
      if (version !== this.textureSwapVersion || active !== this.maintenanceActive) return
      model.bindTexture(0, texture.id)
    })
  }

  private stopMaintenance(restoreTexture = true) {
    if (this.maintenanceTicker) {
      Ticker.shared.remove(this.maintenanceTicker)
      this.maintenanceTicker = null
    }
    this.setParameterValue('ParamMouseX', 0)
    this.setParameterValue('ParamMouseY', 0)
    this.setParameterValue('ParamMouseLeftDown', false)
    if (!this.resting) this.setParameterValue('ParamBodyAngleZ', 0)
    if (restoreTexture) this.swapMaintenanceTexture(false)
  }

  public setMaintenanceActive(active: boolean) {
    this.stopMaintenance(false)
    this.swapMaintenanceTexture(active)
    if (!active) return

    let elapsed = 0
    this.setParameterValue('ParamMouseLeftDown', true)

    this.maintenanceTicker = (ticker) => {
      elapsed += ticker.deltaMS
      const sweep = Math.sin((elapsed / 1_440) * Math.PI * 2 - Math.PI / 2)
      const lift = Math.cos((elapsed / 720) * Math.PI * 2) * 0.08
      const xRange = this.getParameterValueRange('ParamMouseX')
      const yRange = this.getParameterValueRange('ParamMouseY')
      const xAmplitude = xRange ? (xRange.max - xRange.min) * 0.32 : 0.65
      const xCenter = xRange ? (xRange.max + xRange.min) / 2 : 0
      const yCenter = yRange ? (yRange.max + yRange.min) / 2 : 0

      this.setParameterValue('ParamMouseX', xCenter + sweep * xAmplitude)
      this.setParameterValue('ParamMouseY', yCenter + lift)
      this.setParameterValue('ParamMouseLeftDown', true)
      this.setParameterValue('ParamBodyAngleZ', sweep * 1.5)
    }

    Ticker.shared.add(this.maintenanceTicker)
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
