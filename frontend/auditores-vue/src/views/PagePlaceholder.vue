<template>
  <section>
    <header class="page-heading">
      <div>
        <p class="eyebrow">{{ $route.meta.role === "admin" ? "Administration" : "Your space" }}</p>
        <h1>{{ $route.meta.title }}</h1>
        <p class="page-description">
          Shared layout and protected routing are ready. Page features will be migrated in their planned phase.
        </p>
      </div>
    </header>
    <div class="card">
      <p class="muted">This page is a Phase 1 placeholder.</p>
    </div>
  </section>
</template>
