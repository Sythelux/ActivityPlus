<template>
  <div class="circle-manager">
    <div class="section-header">
      <h2 class="section-title primary-read-text-color">{{ $t($i18nTags.circles.title) }}</h2>
      <mu-button v-if="circles.length > 0" class="create-circle-btn" color="primary" @click="showCreateDialog = true">
        <mu-icon left value="add"></mu-icon>
        {{ $t($i18nTags.circles.create) }}
      </mu-button>
    </div>

    <div class="circles-container" v-if="circles.length > 0">
      <div class="circles-list">
        <CircleCard
          v-for="circle in circles"
          :key="circle.id"
          :circle="circle"
          :is-active="selectedCircle?.id === circle.id"
          @click="selectCircle"
        />
      </div>
    </div>

    <div class="empty-state" v-else>
      <mu-icon class="empty-icon" value="group_work" :size="64" />
      <p class="empty-text primary-read-text-color">{{ $t($i18nTags.circles.empty) }}</p>
      <mu-button color="primary" @click="showCreateDialog = true">
        <mu-icon left value="add"></mu-icon>
        {{ $t($i18nTags.circles.createFirst) }}
      </mu-button>
    </div>

    <mu-dialog :open="showCreateDialog" @close="showCreateDialog = false" :title="$t($i18nTags.circles.createNew)">
      <mu-text-field
        v-model="newCircleName"
        :label="$t($i18nTags.circles.circleName)"
        :label-float="true"
        full-width
        @keyup.enter="createCircle"
      />
      <mu-button slot="actions" flat @click="showCreateDialog = false">{{ $t($i18nTags.common.cancel) }}</mu-button>
      <mu-button slot="actions" color="primary" @click="createCircle" :disabled="!newCircleName.trim()">{{ $t($i18nTags.circles.create) }}</mu-button>
    </mu-dialog>

    <mu-dialog :open="showEditDialog" @close="showEditDialog = false" :title="$t($i18nTags.circles.editCircle)">
      <mu-text-field
        v-model="editCircleName"
        :label="$t($i18nTags.circles.circleName)"
        :label-float="true"
        full-width
      />
      <mu-button
        v-if="selectedCircle"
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
import { defineComponent, ref, onMounted } from "vue"
import { mapState, mapActions } from "vuex"
import { mastodonentities } from '@/interface'
import CircleCard from './CircleCard.vue'

export default defineComponent({
  components: {
    CircleCard
  },
  data() {
    return {
      showCreateDialog: false,
      showEditDialog: false,
      newCircleName: '',
      editCircleName: '',
      selectedCircle: null as mastodonentities.List | null
    }
  },
  computed: {
    ...mapState(['circles', 'circleAccounts', 'currentUserAccount'])
  },
  async mounted() {
    await this.fetchCircles()
    for (const circle of this.circles) {
      await this.fetchCircleAccounts(circle.id)
    }
  },
  methods: {
    ...mapActions([
      'fetchCircles',
      'fetchCircleAccounts',
      'createCircle',
      'updateCircle',
      'deleteCircle'
    ]),
    async selectCircle(circle: mastodonentities.List) {
      this.selectedCircle = circle
      await this.fetchCircleAccounts(circle.id)
      this.$emit('select', circle)
    },
    async createNewCircle() {
      if (!this.newCircleName.trim()) return
      try {
        await this.$store.dispatch('createCircle', { title: this.newCircleName.trim() })
        this.showCreateDialog = false
        this.newCircleName = ''
      } catch (e) {
        console.error('Failed to create circle:', e)
      }
    },
    async updateExistingCircle() {
      if (!this.selectedCircle || !this.editCircleName.trim()) return
      try {
        await this.$store.dispatch('updateCircle', {
          circleId: this.selectedCircle.id,
          title: this.editCircleName.trim()
        })
        this.showEditDialog = false
      } catch (e) {
        console.error('Failed to update circle:', e)
      }
    },
    async removeCircle() {
      if (!this.selectedCircle) return
      try {
        await this.$store.dispatch('deleteCircle', this.selectedCircle.id)
        this.selectedCircle = null
        this.showEditDialog = false
      } catch (e) {
        console.error('Failed to delete circle:', e)
      }
    }
  }
})
</script>

<style lang="less" scoped>
.circle-manager {
  padding: 16px;

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;

    .section-title {
      font-size: 24px;
      font-weight: 500;
      margin: 0;
    }
  }

  .circles-container {
    .circles-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  }

  .empty-state {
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
      font-size: 16px;
      margin-bottom: 24px;
    }
  }

  .delete-circle-btn {
    margin-top: 16px;
  }
}
</style>
