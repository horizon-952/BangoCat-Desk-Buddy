<script setup lang="ts">
import type { MaintenanceOperation } from '@/utils/maintenance'

defineProps<{
  operation: MaintenanceOperation
}>()
</script>

<template>
  <div
    class="maintenance-animation"
    :data-operation="operation"
    data-testid="maintenance-animation"
  >
    <div
      class="brush"
      data-testid="maintenance-brush"
    >
      <span class="brush-handle" />
      <span class="brush-ferrule" />
      <span class="brush-bristles" />
    </div>

    <div
      class="dust"
      data-testid="maintenance-dust"
    >
      <span
        v-for="index in 14"
        :key="index"
        :style="`--dust-index: ${index}`"
      />
    </div>
  </div>
</template>

<style scoped>
.maintenance-animation {
  display: contents;
}

.brush {
  position: absolute;
  top: 59.5%;
  left: 6%;
  width: 29%;
  height: 12%;
  transform-origin: 79% 52%;
  animation: sweep 0.72s ease-in-out infinite alternate;
  pointer-events: none;
}

.brush-handle,
.brush-ferrule,
.brush-bristles {
  position: absolute;
  display: block;
  box-sizing: border-box;
  border: max(1px, 0.32vw) solid #191919;
}

.brush-handle {
  top: 33%;
  right: 0;
  width: 78%;
  height: 30%;
  border-radius: 999px;
  background: #f2b916;
  box-shadow: inset 0 max(1px, 0.32vw) 0 #ffd84d;
}

.brush-handle::after {
  position: absolute;
  top: 50%;
  right: 6%;
  width: clamp(3px, 1.15vw, 7px);
  aspect-ratio: 1;
  border: max(1px, 0.2vw) solid #f8d44c;
  border-radius: 50%;
  background: #292929;
  content: '';
  transform: translateY(-50%);
}

.brush-ferrule {
  z-index: 1;
  top: 17%;
  left: 16%;
  width: 25%;
  height: 63%;
  border-radius: 10%;
  background: #d9e0e2;
  box-shadow:
    inset 0 max(1px, 0.25vw) 0 #f6f8f8,
    inset 0 max(-2px, -0.32vw) 0 #778287;
}

.brush-ferrule::after {
  position: absolute;
  top: 10%;
  bottom: 10%;
  left: 35%;
  width: max(2px, 0.55vw);
  border-radius: 999px;
  background: #505a5f;
  content: '';
}

.brush-bristles {
  top: 4%;
  left: -3%;
  width: 23%;
  height: 90%;
  border-right: 0;
  border-radius: 28% 0 0 28%;
  background: repeating-linear-gradient(0deg, #5b3823 0 3px, #95633d 3px 6px);
  clip-path: polygon(100% 23%, 100% 77%, 14% 100%, 0 91%, 9% 73%, 0 56%, 9% 38%, 0 19%, 14% 0);
}

.brush-bristles::before,
.brush-bristles::after {
  position: absolute;
  right: 0;
  left: 0;
  height: max(1px, 0.2vw);
  background: #bd8a5c;
  content: '';
}

.brush-bristles::before {
  top: 33%;
}

.brush-bristles::after {
  top: 67%;
}

.dust {
  position: absolute;
  z-index: 3;
  top: 60.5%;
  left: 3%;
  width: 20%;
  height: 25%;
  animation: dust-follow 0.72s ease-in-out infinite alternate;
  pointer-events: none;
}

.dust span {
  --dust-x: 28%;
  --dust-y: 38%;
  --dust-width: 4px;
  --dust-height: 3px;
  --dust-drift: 8px;
  --dust-rise: 24px;
  --dust-twist: 12deg;
  --dust-opacity: 0.46;
  --dust-blur: 0.4px;
  --dust-duration: 1.05s;
  position: absolute;
  bottom: var(--dust-y);
  left: var(--dust-x);
  width: var(--dust-width);
  height: var(--dust-height);
  border-radius: 46% 54% 58% 42%;
  background: #777;
  box-shadow: 1px 1px 1px rgb(70 70 70 / 20%);
  filter: blur(var(--dust-blur));
  opacity: 0;
  animation: dust-drift var(--dust-duration) cubic-bezier(0.16, 0.72, 0.3, 1) infinite;
  animation-delay: calc(var(--dust-index) * -0.17s);
}

.dust span::after {
  position: absolute;
  top: 8%;
  left: 62%;
  width: 76%;
  height: 82%;
  border-radius: 58% 42% 46% 54%;
  background: inherit;
  content: '';
}

.dust span:nth-child(2n) {
  background: #969696;
}

.dust span:nth-child(3n) {
  background: #626262;
}

.dust span:nth-child(3n)::after {
  display: none;
}

.dust::before,
.dust::after {
  position: absolute;
  bottom: 40%;
  border-radius: 48% 52% 44% 56%;
  background: rgb(86 86 86 / 62%);
  filter: blur(1.6px);
  opacity: 0;
  content: '';
}

.dust::before {
  left: 13%;
  width: 23px;
  height: 15px;
  box-shadow:
    11px -4px 0 rgb(112 112 112 / 48%),
    22px 2px 0 rgb(72 72 72 / 38%);
  animation: dust-puff-left 1.18s ease-out infinite;
}

.dust::after {
  left: 31%;
  width: 18px;
  height: 12px;
  box-shadow:
    9px 1px 0 rgb(100 100 100 / 46%),
    17px -5px 0 rgb(68 68 68 / 34%);
  animation: dust-puff-right 1.36s ease-out -0.62s infinite;
}

.dust span:nth-child(1) {
  --dust-x: 17%;
  --dust-y: 38%;
  --dust-width: 3px;
  --dust-height: 2px;
  --dust-drift: -7px;
  --dust-rise: 19px;
  --dust-twist: -24deg;
  --dust-opacity: 0.36;
  --dust-duration: 0.92s;
}
.dust span:nth-child(2) {
  --dust-x: 24%;
  --dust-y: 44%;
  --dust-width: 6px;
  --dust-height: 5px;
  --dust-drift: 4px;
  --dust-rise: 31px;
  --dust-twist: 18deg;
  --dust-opacity: 0.42;
  --dust-blur: 0.8px;
  --dust-duration: 1.26s;
}
.dust span:nth-child(3) {
  --dust-x: 32%;
  --dust-y: 35%;
  --dust-width: 2px;
  --dust-height: 2px;
  --dust-drift: 13px;
  --dust-rise: 23px;
  --dust-twist: 42deg;
  --dust-opacity: 0.55;
  --dust-duration: 0.84s;
}
.dust span:nth-child(4) {
  --dust-x: 39%;
  --dust-y: 42%;
  --dust-width: 8px;
  --dust-height: 4px;
  --dust-drift: 18px;
  --dust-rise: 37px;
  --dust-twist: -16deg;
  --dust-opacity: 0.3;
  --dust-blur: 1.2px;
  --dust-duration: 1.42s;
}
.dust span:nth-child(5) {
  --dust-x: 13%;
  --dust-y: 48%;
  --dust-width: 4px;
  --dust-height: 3px;
  --dust-drift: -11px;
  --dust-rise: 28px;
  --dust-twist: 31deg;
  --dust-opacity: 0.44;
  --dust-duration: 1.12s;
}
.dust span:nth-child(6) {
  --dust-x: 46%;
  --dust-y: 37%;
  --dust-width: 3px;
  --dust-height: 3px;
  --dust-drift: 8px;
  --dust-rise: 18px;
  --dust-twist: -37deg;
  --dust-opacity: 0.5;
  --dust-duration: 0.78s;
}
.dust span:nth-child(7) {
  --dust-x: 27%;
  --dust-y: 32%;
  --dust-width: 9px;
  --dust-height: 6px;
  --dust-drift: 2px;
  --dust-rise: 43px;
  --dust-twist: 14deg;
  --dust-opacity: 0.26;
  --dust-blur: 1.5px;
  --dust-duration: 1.54s;
}
.dust span:nth-child(8) {
  --dust-x: 36%;
  --dust-y: 50%;
  --dust-width: 2px;
  --dust-height: 2px;
  --dust-drift: 16px;
  --dust-rise: 26px;
  --dust-twist: 52deg;
  --dust-opacity: 0.58;
  --dust-duration: 0.96s;
}
.dust span:nth-child(9) {
  --dust-x: 20%;
  --dust-y: 34%;
  --dust-width: 5px;
  --dust-height: 4px;
  --dust-drift: -4px;
  --dust-rise: 35px;
  --dust-twist: -12deg;
  --dust-opacity: 0.34;
  --dust-blur: 0.7px;
  --dust-duration: 1.34s;
}
.dust span:nth-child(10) {
  --dust-x: 43%;
  --dust-y: 45%;
  --dust-width: 4px;
  --dust-height: 2px;
  --dust-drift: 23px;
  --dust-rise: 21px;
  --dust-twist: 27deg;
  --dust-opacity: 0.46;
  --dust-duration: 0.88s;
}
.dust span:nth-child(11) {
  --dust-x: 9%;
  --dust-y: 41%;
  --dust-width: 3px;
  --dust-height: 3px;
  --dust-drift: -15px;
  --dust-rise: 24px;
  --dust-twist: -44deg;
  --dust-opacity: 0.39;
  --dust-duration: 1.08s;
}
.dust span:nth-child(12) {
  --dust-x: 51%;
  --dust-y: 39%;
  --dust-width: 7px;
  --dust-height: 5px;
  --dust-drift: 14px;
  --dust-rise: 39px;
  --dust-twist: 22deg;
  --dust-opacity: 0.28;
  --dust-blur: 1.3px;
  --dust-duration: 1.48s;
}
.dust span:nth-child(13) {
  --dust-x: 30%;
  --dust-y: 47%;
  --dust-width: 2px;
  --dust-height: 2px;
  --dust-drift: 7px;
  --dust-rise: 16px;
  --dust-twist: -30deg;
  --dust-opacity: 0.56;
  --dust-duration: 0.74s;
}
.dust span:nth-child(14) {
  --dust-x: 16%;
  --dust-y: 31%;
  --dust-width: 6px;
  --dust-height: 3px;
  --dust-drift: -8px;
  --dust-rise: 33px;
  --dust-twist: 38deg;
  --dust-opacity: 0.32;
  --dust-blur: 0.9px;
  --dust-duration: 1.2s;
}

@keyframes dust-follow {
  from {
    left: 0;
    transform: translateY(-10%);
  }

  to {
    left: 6%;
    transform: translateY(16%);
  }
}

@keyframes sweep {
  from {
    left: 3%;
    transform: rotate(12deg);
  }

  to {
    left: 9%;
    transform: rotate(-12deg);
  }
}

@keyframes dust-puff-left {
  0% {
    opacity: 0.18;
    transform: translate(0, 0) scale(0.45);
  }

  18% {
    opacity: 0.76;
  }

  58% {
    opacity: 0.46;
  }

  100% {
    opacity: 0;
    transform: translate(-12px, -34px) scale(1.65) rotate(-13deg);
  }
}

@keyframes dust-puff-right {
  0% {
    opacity: 0.14;
    transform: translate(0, 0) scale(0.5);
  }

  20% {
    opacity: 0.7;
  }

  62% {
    opacity: 0.4;
  }

  100% {
    opacity: 0;
    transform: translate(18px, -29px) scale(1.5) rotate(17deg);
  }
}

@keyframes dust-drift {
  0% {
    opacity: 0;
    transform: translate(0, 0) rotate(0) scale(0.28);
  }

  14% {
    opacity: calc(var(--dust-opacity) + 0.18);
  }

  46% {
    opacity: var(--dust-opacity);
  }

  100% {
    opacity: 0;
    transform: translate(var(--dust-drift), calc(var(--dust-rise) * -1)) rotate(var(--dust-twist)) scale(1.42);
  }
}

@media (prefers-reduced-motion: reduce) {
  .brush {
    animation-duration: 1.4s;
  }

  .dust span {
    animation-duration: 2s;
  }
}
</style>
