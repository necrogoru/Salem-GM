<script setup lang="ts">
import SalCard from '@/components/sal-ui/SalCard.vue'
import { useLocale } from '@/composables/game/useLocale'

const { messages } = useLocale()
</script>

<template>
  <SalCard>
    <details
      class="lobby-information"
      data-testid="lobby-information">
      <summary class="lobby-information__summary">
        {{ messages.lobby.information.title }}
      </summary>

      <div class="lobby-information__content">
        <p class="lobby-information__summary-text">
          {{ messages.app.description }}
        </p>

        <section class="lobby-information__section">
          <h3 class="lobby-information__heading">
            {{ messages.lobby.information.featuresTitle }}
          </h3>

          <ul class="lobby-information__features">
            <li
              v-for="feature in messages.lobby.information.features"
              :key="feature">
              {{ feature }}
            </li>
          </ul>
        </section>

        <section class="lobby-information__section">
          <h3 class="lobby-information__heading">
            {{ messages.lobby.information.faqTitle }}
          </h3>

          <dl class="lobby-information__faq">
            <div
              v-for="faq in messages.lobby.information.faqs"
              :key="faq.question"
              class="lobby-information__faq-item">
              <dt class="lobby-information__question">
                {{ faq.question }}
              </dt>

              <dd class="lobby-information__answer">
                {{ faq.answer }}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </details>
  </SalCard>
</template>

<style scoped>
.lobby-information__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-3);
  min-height: var(--sal-control-md);
  padding: var(--sal-space-1) 0;
  font-family: var(--sal-font-display);
  font-size: var(--sal-font-size-md);
  font-weight: var(--sal-font-weight-bold);
  letter-spacing: var(--sal-tracking-tight);
  color: var(--sal-text-primary);
  cursor: pointer;
  list-style: none;
}

.lobby-information__summary::-webkit-details-marker {
  display: none;
}

.lobby-information__summary::after {
  content: '';
  flex-shrink: 0;
  width: var(--sal-space-2);
  height: var(--sal-space-2);
  border-right: var(--sal-border-width-step) solid var(--sal-accent-primary);
  border-bottom: var(--sal-border-width-step) solid var(--sal-accent-primary);
  transform: rotate(45deg);
  transition: transform var(--sal-transition-instant);
}

.lobby-information[open] .lobby-information__summary::after {
  transform: rotate(225deg);
}

.lobby-information__content {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-4);
  margin-top: var(--sal-space-3);
  padding-top: var(--sal-space-4);
  border-top: var(--sal-border-width-thin) solid var(--sal-border-hud);
}

.lobby-information__summary-text {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  line-height: 1.45;
  color: var(--sal-text-secondary);
}

.lobby-information__section {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
}

.lobby-information__heading {
  margin: 0;
  font-family: var(--sal-font-display);
  font-size: var(--sal-font-size-sm);
  font-weight: var(--sal-font-weight-bold);
  letter-spacing: var(--sal-tracking-tight);
  color: var(--sal-text-primary);
}

.lobby-information__features {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-1);
  margin: 0;
  padding-left: var(--sal-space-5);
  font-size: var(--sal-font-size-sm);
  line-height: 1.45;
  color: var(--sal-text-secondary);
}

.lobby-information__faq {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-3);
  margin: 0;
}

.lobby-information__faq-item {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-1);
}

.lobby-information__question {
  font-size: var(--sal-font-size-sm);
  font-weight: var(--sal-font-weight-semibold);
  line-height: 1.45;
  color: var(--sal-text-primary);
}

.lobby-information__answer {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  line-height: 1.45;
  color: var(--sal-text-secondary);
}
</style>
