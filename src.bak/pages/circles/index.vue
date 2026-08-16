<template>
  <div class="circles-page">
    <CircleManager @select="onCircleSelect" />
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue"
import { mapState, mapActions } from "vuex"
import CircleManager from '@/components/Circles/CircleManager.vue'
import { mastodonentities } from '@/interface'

export default defineComponent({
  components: {
    CircleManager
  },
  data() {
    return {
      selectedCircle: null as mastodonentities.List | null
    }
  },
  computed: {
    ...mapState(['circles', 'circleAccounts'])
  },
  methods: {
    ...mapActions(['fetchCircles', 'fetchCircleAccounts']),
    onCircleSelect(circle: mastodonentities.List) {
      this.selectedCircle = circle
      this.$router.push({
        name: 'circletimeline',
        params: { circleId: circle.id }
      })
    }
  },
  async mounted() {
    await this.fetchCircles()
    for (const circle of this.circles) {
      await this.fetchCircleAccounts(circle.id)
    }
  }
})
</script>

<style lang="less" scoped>
.circles-page {
  min-height: 100vh;
}
</style>
