<template>
  <div
    class="account-card"
    :class="{ 'account-card-dragging': isDragging }"
    :draggable="true"
    @dragstart="onDragStart"
    @dragend="onDragEnd"
    @click="onAccountClick"
  >
    <mu-avatar class="account-avatar">
      <img :src="account.avatar" :alt="account.username" />
    </mu-avatar>
    <div class="account-name primary-read-text-color">
      {{ displayName || account.username }}
    </div>
    <div class="account-acct secondary-read-text-color">
      @{{ account.acct }}
    </div>
  </div>
</template>

<script lang="ts">
import { PropType, defineComponent, computed } from "vue"
import { mastodonentities } from '@/interface'

export default defineComponent({
  props: {
    account: {
      type: Object as PropType<mastodonentities.Account>,
      required: true
    }
  },
  emits: ['click', 'dragstart', 'dragend'],
  data() {
    return {
      isDragging: false
    }
  },
  computed: {
    displayName(): string {
      return this.account.display_name || this.account.username
    }
  },
  methods: {
    onDragStart(event: DragEvent) {
      this.isDragging = true
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('application/json', JSON.stringify({
          accountId: this.account.id,
          account: this.account
        }))
      }
      this.$emit('dragstart', this.account)
    },
    onDragEnd() {
      this.isDragging = false
      this.$emit('dragend')
    },
    onAccountClick() {
      this.$emit('click', this.account)
    }
  }
})
</script>

<style lang="less" scoped>
.account-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 8px;
  border-radius: 8px;
  cursor: grab;
  transition: all 0.2s ease;
  user-select: none;

  &:hover {
    background-color: rgba(0, 0, 0, 0.04);
  }

  &:active {
    cursor: grabbing;
  }

  &.account-card-dragging {
    opacity: 0.5;
    transform: scale(0.95);
  }

  .account-avatar {
    width: 56px;
    height: 56px;
    margin-bottom: 8px;
  }

  .account-name {
    font-size: 13px;
    font-weight: 500;
    text-align: center;
    max-width: 80px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .account-acct {
    font-size: 11px;
    text-align: center;
    max-width: 80px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    margin-top: 2px;
  }
}
</style>
