/* empty css                                               */
import { createElementBlock as e, normalizeClass as t, openBlock as n, renderSlot as r } from "vue";
//#region src/components/button/Button.vue
var i = ["disabled"], a = {
	__name: "Button",
	props: {
		type: {
			type: String,
			default: "default"
		},
		disabled: {
			type: Boolean,
			default: !1
		}
	},
	emits: ["click"],
	setup(a, { emit: o }) {
		let s = o;
		function c(e) {
			s("click", e);
		}
		return (o, s) => (n(), e("button", {
			class: t(["my-btn", [`my-btn--${a.type}`, { "is-disabled": a.disabled }]]),
			disabled: a.disabled,
			onClick: c
		}, [r(o.$slots, "default")], 10, i));
	}
};
//#endregion
export { a as default };
