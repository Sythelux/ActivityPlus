<template>
  <div class="circle-card" :class="{ 'circle-card-active': isActive }" @click="onCircleClick">
    <div class="circle-avatar-container" :style="circleSizeStyle">
      <div class="circle-avatars" v-if="accounts.length > 0">
        <div
          v-for="(account, index) in displayedAvatars"
          :key="account.id"
          class="circle-mini-avatar"
          :style="getMiniAvatarStyle(index)"
        >
          <img :src="account.avatar" :alt="account.username" />
        </div>
      </div>
      <mu-icon v-else class="circle-placeholder-icon" value="people" :size="iconSize" />
    </div>
    <div class="circle-info">
      <div class="circle-name primary-read-text-color">{{ circle.title }}</div>
      <div class="circle-count secondary-read-text-color">{{ accounts.length }} {{ $t($i18nTags.circles.members) }}</div>
    </div>
  </div>
</template>

<script lang="ts">
import { PropType, defineComponent } from "vue"
import { mapState } from "vuex"
import { mastodonentities } from '@/interface'

export default defineComponent({
  props: {
    circle: {
      type: Object as PropType<mastodonentities.List>,
      required: true
    },
    isActive: {
      type: Boolean,
      default: false
    }
  },
  computed: {
    ...mapState(['circleAccounts']),
    accounts(): mastodonentities.Account[] {
      return this.circleAccounts[this.circle.id] || []
    },
    displayedAvatars(): mastodonentities.Account[] {
      return this.accounts.slice(0, 4)
    },
    circleSizeStyle(): Record<string, string> {
      return {
        width: '64px',
        height: '64px'
      }
    },
    iconSize(): number {
      return 32
    }
  },
  methods: {
    getMiniAvatarStyle(index: number): Record<string, string> {
      const positions = [
        { top: '0', left: '0' },
        { top: '0', right: '0' },
        { bottom: '0', left: '0' },
        { bottom: '0', right: '0' }
      ]
      return {
        ...positions[index],
        position: 'absolute',
        width: '24px',
        height: '24px'
      }
    },
    onCircleClick() {
      this.$emit('click', this.circle)
    }
  }
})
</script>

<style lang="less" scoped>
.circle-card {
  display: flex;
  align-items: center;
  padding: 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s ease;

  &:hover {
    background-color: rgba(0, 0, 0, 0.04);
  }

  &.circle-card-active {
    background-color: rgba(66, 133, 244, 0.1);
  }

  .circle-avatar-container {
    position: relative;
    border-radius: 50%;
    background-color: #4285f4;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;

    .circle-placeholder-icon {
      color: white;
    }

    .circle-avatars {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      border-radius: 50%;

      .circle-mini-avatar {
        border-radius: 50%;
        overflow: hidden;
        border: 2px solid white;

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }
    }
  }

  .circle-info {
    margin-left: 12px;
    flex: 1;

    .circle-name {
      font-size: 14px;
      font-weight: 500;
    }

    .circle-count {
      font-size: 12px;
      margin-top: 2px;
    }
  }
}
</style>
