import {advertiseTier} from './advertiseTier.js'
import {careersPage, employer, jobPosting} from './careers.js'
import {banner} from './banner.js'
import {event} from './event.js'
import {fundingProgramme, fundingType} from './grants.js'
import {homeHero} from './homeHero.js'
import {homePage} from './homePage.js'
import {mediaItem} from './mediaItem.js'
import {newsAggregator, newsAggregatorState, newsPublishSignal} from './newsAggregator.js'
import {newsArticle} from './newsArticle.js'
import {newsSource} from './newsSource.js'
import {assetClass, capitalType} from './newsTaxonomy.js'
import {page} from './page.js'
import {partnerPage} from './partnerPage.js'
import {siteSettings} from './siteSettings.js'
import {socialHighlight} from './socialHighlight.js'
import {sponsor} from './sponsor.js'
import {sponsorItem} from './sponsorItem.js'
import {thoughtLeader} from './thoughtLeader.js'
import {hiringRole} from './hiringRole.js'
import {trackedFund} from './trackedFund.js'
import {fundCandidate} from './fundCandidate.js'

export const schemaTypes = [
  newsArticle,
  newsSource,
  capitalType,
  assetClass,
  newsAggregator,
  newsAggregatorState,
  newsPublishSignal,
  jobPosting,
  employer,
  careersPage,
  homePage,
  homeHero,
  fundingType,
  fundingProgramme,
  banner,
  siteSettings,
  sponsor,
  sponsorItem,
  event,
  socialHighlight,
  thoughtLeader,
  hiringRole,
  mediaItem,
  trackedFund,
  fundCandidate,
  partnerPage,
  advertiseTier,
  page,
]
