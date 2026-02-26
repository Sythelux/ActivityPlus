<template>
  <div class="circle-timeline-page">
    <div class="circle-header">
      <mu-button icon @click="goBack">
        <mu-icon value="arrow_back" />
      </mu-button>
      <h2 class="circle-title primary-read-text-color">{{ circle?.title }}</h2>
      <mu-button icon @click="showEditDialog = true">
        <mu-icon value="edit" />
      </mu-button>
    </div>

    <div class="circle-content" v-if="circle">
      <div class="members-section" v-if="accounts.length > 0">
        <h3 class="section-title secondary-read-text-color">
          {{ accounts.length }} {{ $t($i18nTags.circles.members) }}
        </h3>
        <div class="members-grid">
          <div
            v-for="account in accounts"
            :key="account.id"
            class="member-item"
            @click="openAccount(account)"
          >
            <mu-avatar class="member-avatar">
              <img :src="account.avatar" :alt="account.username" />
            </mu-avatar>
            <div class="member-name primary-read-text-color">
              {{ account.display_name || account.username }}
            </div>
            <div class="member-acct secondary-read-text-color">
              @{{ account.acct }}
            </div>
          </div>
        </div>
      </div>

      <div class="empty-members" v-else>
        <mu-icon class="empty-icon" value="people" :size="48" />
        <p class="empty-text secondary-read-text-color">
          {{ $t($i18nTags.circles.empty) }}
        </p>
      </div>
    </div>

    <mu-dialog :open="showEditDialog" @close="showEditDialog = false" :title="$t($i18nTags.circles.editCircle)">
      <mu-text-field
        v-model="editCircleName"
        :label="$t($i18nTags.circles.circleName)"
        :label-float="true"
        full-width
      />
      <mu-button
        class="delete-circle-btn"
        color="error"
        @click="deleteCircle"
      >
        {{ $t($i18nTags.circles.delete) }}
      </mu-button>
      <mu-button slot="actions" flat @click="showEditDialog = false">{{ $t($i18nTags.common.cancel) }}</mu-button>
      <mu-button slot="actions" color="primary" @click="updateCircle" :disabled="!editCircleName.trim()">{{ $t($i18nTags.common.save) }}</mu-button>
    </mu-dialog>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, computed, onMounted } from "vue"
import { mapState, mapActions } from "vuex"
import { mastodonentities } from '@/interface'

export default defineComponent({
  data() {
    return {
      showEditDialog: false,
      editCircleName: ''
    }
  },
  computed: {
    ...mapState(['circles', 'circleAccounts']),
    circle(): mastodonentities.List | undefined {
      return this.circles.find(c => c.id === this.$route.params.circleId)
    },
    accounts(): mastodonentities.Account[] {
      return this.circleAccounts[this.$route.params.circleId] || []
    }
  },
  async mounted() {
    const circleId = this.$route.params.circleId as string
    await this.fetchCircleAccounts(circleId)
    if (this.circle) {
      this.editCircleName = this.circle.title
    }
  },
  methods: {
    ...mapActions(['fetchCircleAccounts', 'updateCircle', 'deleteCircle']),
    goBack() {
      this.$router.push('/circles')
    },
    openAccount(account: mastodonentities.Account) {
      window.open(account.url, '_blank')
    },
    async updateExistingCircle() {
      if (!this.circle || !this.editCircleName.trim()) return
      try {
        await this.$store.dispatch('updateCircle', {
          circleId: this.circle.id,
          title: this.editCircleName.trim()
        })
        this.showEditDialog = false
      } catch (e) {
        console.error('Failed to update circle:', e)
      }
    },
    async removeCircle() {
      if (!this.circle) return
      try {
        await this.$store.dispatch('deleteCircle', this.circle.id)
        this.$router.push('/circles')
      } catch (e) {
        console.error('Failed to delete circle:', e)
      }
    }
  }
})
</script>

<style lang="less" scoped>
.circle-timeline-page {
  min-height: 100vh;
  padding: 16px;

  .circle-header {
    display: flex;
    align-items: center;
    margin-bottom: 24px;

    .circle-title {
      flex: 1;
      font-size: 24px;
      font-weight: 500;
      margin: 0 16px;
    }
  }

  .members-section {
    .section-title {
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 16px;
    }

    .members-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
      gap: 16px;

      .member-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 12px;
        border-radius: 8px;
        cursor: pointer;
        transition: background-color 0.2s ease;

        &:hover {
          background-color: rgba(0, 0, 0, 0.04);
        }

        .member-avatar {
          width: 56px;
          height: 56px;
          margin-bottom: 8px;
        }

        .member-name {
          font-size: 13px;
          font-weight: 500;
          text-align: center;
          max-width: 100px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .member-acct {
          font-size: 11px;
          text-align: center;
          max-width: 100px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          margin-top: 2px;
        }
      }
    }
  }

  .empty-members {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 48px;
    text-align: center;

    .empty-icon {
      color: rgba(0, 0, 0, 0.26);
      margin-bottom: 16px;
    }

    .empty-text {
      font-size: 14px;
    }
  }

  .delete-circle-btn {
    margin-top: 16px;
  }
}
</style>
