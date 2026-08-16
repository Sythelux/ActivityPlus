<template>
  <div class="profile-page-container" v-loading="isLoading" ref="profileContainer">
    <div class="profile-header" v-if="account">
      <div class="profile-cover" :style="{ backgroundImage: `url(${account.header})` }"></div>
      
      <div class="profile-banner-content">
        <div class="profile-avatar-section">
          <mu-avatar :size="100" class="profile-avatar">
            <img :src="account.avatar" :alt="account.username">
          </mu-avatar>
        </div>
        
        <div class="profile-name-row">
          <div class="profile-name-info">
            <span class="profile-display-name" v-html="account.display_name || account.username"></span>
            <mu-badge v-if="account.bot" content="bot" color="primary"></mu-badge>
          </div>
          <div class="profile-stats">
            <span class="profile-stat">
              <strong>{{ formatNumber(account.followers_count) }}</strong> {{ $t($i18nTags.profile.followers_label) }}
            </span>
            <span class="stat-separator">-</span>
            <span class="profile-stat">
              <strong>{{ formatNumber(account.following_count) }}</strong> {{ $t($i18nTags.profile.following_label) }}
            </span>
          </div>
        </div>
        
        <div class="profile-actions">
          <mu-button 
            v-if="!isCurrentUser && (!relationship || !relationship.following)" 
            color="primary" 
            @click="followAccount"
            :disabled="relationship && relationship.blocking"
          >
            {{ $t($i18nTags.profile.follow) }}
          </mu-button>
          <mu-button 
            v-else-if="isCurrentUser"
            outlined 
            color="primary" 
            @click="openSettings"
          >
            {{ $t($i18nTags.profile.edit_profile) }}
          </mu-button>
          <mu-button 
            v-else
            outlined 
            color="primary" 
            @click="unfollowAccount"
          >
            {{ $t($i18nTags.profile.following) }}
          </mu-button>
          <mu-button 
            outlined 
            color="primary" 
            @click="showAbout = !showAbout"
          >
            {{ $t($i18nTags.profile.about) }}
          </mu-button>
        </div>
      </div>
      
      <transition name="slide">
        <div class="profile-bio-section" v-show="showAbout" v-if="account.note || (account.fields && account.fields.length) || account.created_at">
          <div class="profile-bio" v-if="account.note" v-html="account.note"></div>
          <div class="profile-fields" v-if="account.fields && account.fields.length">
            <div class="profile-field" v-for="(field, index) in account.fields" :key="index">
              <span class="profile-field-name">{{ field.name }}</span>
              <span class="profile-field-value" v-html="field.value"></span>
            </div>
          </div>
          <div class="profile-joined" v-if="account.created_at">
            {{ $t($i18nTags.profile.joined) }} {{ formatJoinDate(account.created_at) }}
          </div>
        </div>
      </transition>
    </div>

    <div class="profile-content">
      <div class="pinned-posts-section" v-if="pinnedStatuses.length > 0">
        <div class="section-header">
          <span class="section-title">{{ $t($i18nTags.profile.pinned_posts) }} ({{ pinnedStatuses.length }})</span>
        </div>
        <div v-masonry-container :style="statusCardsContainerStyle" class="status-cards-container">
          <template v-for="statusId in pinnedStatuses">
            <status-card 
              v-masonry-item
              v-if="statusMap[statusId]" 
              :key="statusId" 
              :status="statusMap[statusId]" 
              :shouldCollapseContent="true"
              :style="statusCardStyle"
            />
          </template>
        </div>
      </div>

      <div class="posts-section">
        <mu-load-more @load="loadMore" :loading="isLoadingMore">
          <div v-masonry-container :style="statusCardsContainerStyle" class="status-cards-container">
            <template v-for="statusId in profileStatuses">
              <status-card 
                v-masonry-item
                v-if="statusMap[statusId]" 
                :key="statusId" 
                :status="statusMap[statusId]" 
                :shouldCollapseContent="true"
                :style="statusCardStyle"
              />
            </template>
            <p class="no-more-status-notice secondary-read-text-color" v-if="noMoreStatuses && profileStatuses.length > 0 && waterfallLineCount === 1">
              {{ $t($i18nTags.timeLines.no_load_more_status_notice) }}
            </p>
            <div class="empty-profile-notice" v-if="!isLoading && profileStatuses.length === 0">
              No posts yet.
            </div>
          </div>
        </mu-load-more>
      </div>
    </div>
  </div>
</template>

<route-meta>
{
  "needOAuth": true
}
</route-meta>

<script lang="ts">
import { Vue, Component, Watch } from 'vue-property-decorator'
import { State, Action, Getter } from 'vuex-class'
import { mastodonentities } from '@/interface'
import { UiWidthCheckConstants } from '@/constant'
import StatusCard from '@/components/StatusCard/index.vue'
import * as Api from '@/api'
import * as moment from 'moment'

function getFitStatusWidth (containerWidth: number, lineCount: number): number {
  return (containerWidth - (lineCount - 1) * UiWidthCheckConstants.TIMELINE_WATER_FALL_GUTTER) / lineCount
}

function calcFitWaterFallLineCount (containerWidth: number, testLineCount: number) {
  if (testLineCount <= 1) return 1

  const testStatusCardWidth = getFitStatusWidth(containerWidth, testLineCount)

  if (testStatusCardWidth > UiWidthCheckConstants.STATUS_CARD_MIN_WIDTH) {
    return testLineCount
  } else {
    return calcFitWaterFallLineCount(containerWidth, testLineCount - 1)
  }
}

@Component({
  components: {
    StatusCard
  }
})
export default class Profile extends Vue {
  @State('profileAccount') account!: mastodonentities.Account | null
  @State('profileStatuses') profileStatuses!: string[]
  @State('pinnedStatuses') pinnedStatuses!: string[]
  @State('statusMap') statusMap!: { [key: string]: mastodonentities.Status }
  @State('relationships') relationships!: { [key: string]: mastodonentities.Relationship }
  @State('currentUserAccount') currentUserAccount!: mastodonentities.Account | null
  @State('appStatus') appStatus!: any

  @Action('fetchProfileAccount') fetchProfileAccount!: (id: string) => Promise<any>
  @Action('fetchProfileStatuses') fetchProfileStatuses!: (options: any) => Promise<any>
  @Action('fetchPinnedStatuses') fetchPinnedStatuses!: (id: string) => Promise<any>
  @Action('followAccountById') followAccount!: (id: string) => Promise<any>
  @Action('unFollowAccountById') unfollowAccount!: (id: string) => Promise<any>

  showAbout: boolean = false
  isLoading: boolean = false
  isLoadingMore: boolean = false
  noMoreStatuses: boolean = false

  get accountId(): string {
    return this.$route.params.accountId
  }

  get isCurrentUser(): boolean {
    return this.currentUserAccount && this.currentUserAccount.id === this.accountId
  }

  get relationship(): mastodonentities.Relationship | null {
    if (!this.account) return null
    return this.relationships[this.account.id] || null
  }

  get contentAreaWidth (): number {
    const isDesktop = this.appStatus.documentWidth > 600
    const drawerWidth = isDesktop 
      ? UiWidthCheckConstants.DRAWER_DESKTOP_WIDTH 
      : UiWidthCheckConstants.DRAWER_MOBILE_WIDTH
    return this.appStatus.documentWidth - drawerWidth
  }

  get waterfallLineCount () {
    if (!this.appStatus.settings.multiLineMode) return 1

    return calcFitWaterFallLineCount(
      this.contentAreaWidth - UiWidthCheckConstants.TIMELINE_WATER_FALL_GUTTER * 2,
      this.appStatus.settings.maximumNumberOfColumnsInMultiLineMode
    )
  }

  get statusCardsContainerStyle () {
    if (this.waterfallLineCount === 1) {
      return {
        maxWidth: `${UiWidthCheckConstants.STATUS_CARD_MAX_WIDTH}px`
      }
    } else {
      const width = this.statusCardMultiLineFinalWidth * this.waterfallLineCount +
        UiWidthCheckConstants.TIMELINE_WATER_FALL_GUTTER * (this.waterfallLineCount - 1)

      return { width: `${width}px` }
    }
  }

  get statusCardMultiLineFinalWidth () {
    let fitWidth = getFitStatusWidth(
      this.contentAreaWidth - UiWidthCheckConstants.TIMELINE_WATER_FALL_GUTTER * 2,
      this.waterfallLineCount
    )

    if (fitWidth > UiWidthCheckConstants.STATUS_CARD_MAX_WIDTH) {
      fitWidth = UiWidthCheckConstants.STATUS_CARD_MAX_WIDTH
    }

    return fitWidth
  }

  get statusCardStyle () {
    if (this.waterfallLineCount === 1) return null

    return {
      width: `${this.statusCardMultiLineFinalWidth}px`
    }
  }

  async mounted() {
    await this.loadProfile()
  }

  @Watch('accountId')
  async onAccountIdChange() {
    this.showAbout = false
    await this.loadProfile()
  }

  async loadProfile() {
    this.isLoading = true
    try {
      await this.fetchProfileAccount(this.accountId)
      await this.fetchProfileStatuses({ id: this.accountId })
      await this.fetchPinnedStatuses(this.accountId)
      
      if (!this.isCurrentUser) {
        const result = await Api.accounts.fetchRelationships([this.accountId])
        if (result.data && result.data.length > 0) {
          this.$store.commit('updateRelationships', { [result.data[0].id]: result.data[0] })
        }
      }
    } catch (e) {
      console.error('Failed to load profile:', e)
    } finally {
      this.isLoading = false
    }
  }

  async loadMore() {
    if (this.isLoadingMore || this.noMoreStatuses) return
    
    this.isLoadingMore = true
    try {
      const result = await this.fetchProfileStatuses({ 
        id: this.accountId, 
        isLoadMore: true 
      })
      if (!result.data || result.data.length === 0) {
        this.noMoreStatuses = true
      }
    } catch (e) {
      console.error('Failed to load more statuses:', e)
    } finally {
      this.isLoadingMore = false
    }
  }

  formatNumber(num: string | number): string {
    const n = typeof num === 'string' ? parseInt(num) : num
    if (n >= 1000000) {
      return (n / 1000000).toFixed(1) + 'M'
    } else if (n >= 1000) {
      return (n / 1000).toFixed(1) + 'K'
    }
    return n.toString()
  }

  formatJoinDate(dateStr: string): string {
    return moment(dateStr).format('MMMM YYYY')
  }

  openSettings() {
    this.$router.push('/settings')
  }
}
</script>

<style lang="less" scoped>
.profile-page-container {
  min-height: 100vh;
  background-color: #f1f1f1;
}

.profile-header {
  background-color: #fff;
  box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
}

.profile-cover {
  height: 280px;
  background-size: cover;
  background-position: center;
}

.profile-banner-content {
  padding: 0 16px 16px;
  margin-top: -60px;
  position: relative;
}

.profile-avatar-section {
  display: inline-block;
  background-color: #fff;
  border-radius: 50%;
  padding: 4px;
}

.profile-avatar {
  border: 4px solid #fff;
  display: block;
}

.profile-name-row {
  margin-top: 8px;
}

.profile-name-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-display-name {
  font-size: 24px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.87);
}

.profile-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  font-size: 14px;
  color: rgba(0, 0, 0, 0.54);
}

.profile-stat {
  strong {
    color: rgba(0, 0, 0, 0.87);
    font-weight: 600;
  }
}

.stat-separator {
  color: rgba(0, 0, 0, 0.38);
}

.profile-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.profile-bio-section {
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  padding: 16px;
  background-color: #fff;
}

.profile-bio {
  font-size: 14px;
  color: rgba(0, 0, 0, 0.87);
  margin-bottom: 12px;
  line-height: 1.5;
  
  /deep/ a {
    color: #2b90d9;
  }
}

.profile-fields {
  margin-bottom: 12px;
}

.profile-field {
  display: flex;
  margin-bottom: 8px;
  flex-wrap: wrap;
  
  .profile-field-name {
    font-weight: 600;
    margin-right: 8px;
    color: rgba(0, 0, 0, 0.87);
  }
  
  .profile-field-value {
    color: rgba(0, 0, 0, 0.54);
    
    /deep/ a {
      color: #2b90d9;
    }
  }
}

.profile-joined {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.54);
  margin-top: 8px;
}

.profile-content {
  padding: 8px 0;
}

.pinned-posts-section {
  margin-bottom: 8px;
  background-color: #fff;
  box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
}

.section-header {
  padding: 12px 16px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.08);
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.87);
}

.status-cards-container {
  margin: 0 auto;
  
  .status-card-container {
    margin-bottom: 8px;
  }
}

.posts-section {
  background-color: #fff;
  box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
}

.no-more-status-notice {
  text-align: center;
  padding: 16px;
  font-size: 14px;
}

.empty-profile-notice {
  text-align: center;
  padding: 48px 16px;
  color: rgba(0, 0, 0, 0.38);
  font-size: 14px;
}

.slide-enter-active,
.slide-leave-active {
  transition: all 0.3s ease;
}

.slide-enter,
.slide-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

@media (max-width: 600px) {
  .profile-cover {
    height: 200px;
  }
  
  .profile-display-name {
    font-size: 20px;
  }
  
  .profile-stats {
    font-size: 13px;
  }
  
  .profile-avatar {
    width: 80px !important;
    height: 80px !important;
  }
}
</style>
