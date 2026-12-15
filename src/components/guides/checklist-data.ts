import {
	Armchair,
	CircleDot,
	ClipboardList,
	Cog,
	Container,
	Gauge,
	Lightbulb,
	Link2,
	type LucideIcon,
	Package,
	ShieldAlert,
	Truck,
	Wind,
} from 'lucide-react'

export type ChecklistSection = {
	id: string
	title: string
	icon: LucideIcon
	intro: string
	items: string[]
	/** The app's defect categories (src/lib/utils-defects.ts) this covers. */
	categories: string[]
}

/**
 * The walk-around, grouped the way a driver moves around the unit. Every
 * category the app lets a driver flag appears in exactly one section, so the
 * guide and the pre-trip form match (checked in tests).
 */
export const CHECKLIST: ChecklistSection[] = [
	{
		id: 'cab',
		title: 'In the cab',
		icon: Armchair,
		intro: 'Start inside: you can check most controls before you walk around.',
		items: [
			'Seat adjusts and locks in place; seat belt latches and retracts.',
			'Steering wheel, pedals, gauges and warning lights work; no warning lights stay on after start-up.',
			'Horn sounds.',
			'Heater and defroster blow warm air onto the windshield.',
			'Wipers sweep cleanly and washers spray; blades are not torn.',
			'Windshield and windows are clean, with no cracks or chips in the driver’s view; side windows open and close.',
			'Mirrors are clean, uncracked, secure and adjusted.',
			'Doors open, close and latch; steps and grab handles are secure.',
		],
		categories: [
			'Cab',
			'Driver Controls',
			'Driver Seat',
			'Horn',
			'Heater',
			'Wipers',
			'Glass',
			'Windows',
			'Mirrors',
		],
	},
	{
		id: 'safety-equipment',
		title: 'Safety and emergency equipment',
		icon: ShieldAlert,
		intro: 'Make sure what you need at the roadside is on board and usable.',
		items: [
			'Warning triangles or other required warning devices are on board.',
			'Fire extinguisher is present, charged and secured, where required.',
			'Spare fuses and other emergency equipment your carrier requires are on board.',
			'If you haul dangerous goods: placards, shipping documents and any required emergency equipment are in place and correct for the load.',
		],
		categories: ['Safety Devices', 'Dangerous Goods'],
	},
	{
		id: 'air-brakes',
		title: 'Air brakes and air lines',
		icon: Wind,
		intro: 'Follow the air brake check you were trained on for your licence, and your jurisdiction’s procedure.',
		items: [
			'Air pressure builds up normally and the governor cuts out and cuts in where it should.',
			'Low-air warning comes on when pressure drops, and spring (parking) brakes apply as required.',
			'No audible air leaks with the brakes released and applied.',
			'Service brake and parking brake hold the vehicle.',
			'Air tanks drained of water and oil, as your carrier requires.',
			'Air lines and gladhands are connected, sealed, supported and not chafed, kinked or leaking.',
			'Brake chambers, slack adjusters and pushrods are secure, with no missing parts or obvious damage.',
		],
		categories: ['Air Brake System', 'Air Lines'],
	},
	{
		id: 'lights',
		title: 'Lights and reflectors',
		icon: Lightbulb,
		intro: 'Turn everything on and walk around: every lamp on the tractor and trailer.',
		items: [
			'Headlights (low and high beam), clearance, identification and marker lamps work.',
			'Turn signals and four-way flashers work, front and rear.',
			'Brake lights and tail lights work on the truck and every trailer.',
			'Licence plate lamp works.',
			'Lenses are clean and not cracked or missing.',
			'Reflectors and conspicuity tape are present, clean and not damaged.',
		],
		categories: ['Lights', 'Reflectors'],
	},
	{
		id: 'tires-wheels',
		title: 'Tires, rims and hubs',
		icon: CircleDot,
		intro: 'Check every wheel position on the power unit and the trailer.',
		items: [
			'Tires are properly inflated, with enough tread and no cuts, bulges or exposed cords.',
			'Duals are not touching each other or the body, and nothing is wedged between them.',
			'Rims are not cracked, bent or damaged; lock rings are seated.',
			'Wheel nuts are all present and tight, with no rust trails or shiny marks that show looseness.',
			'Hubs and seals are not leaking; hub oil is at the right level where there is a sight glass.',
		],
		categories: ['Tires', 'Rims', 'Hubs'],
	},
	{
		id: 'steering',
		title: 'Steering',
		icon: Gauge,
		intro: 'Look at the steering parts you can see and feel for play from the seat.',
		items: [
			'Steering wheel has no excessive free play.',
			'Steering box is secure and not leaking.',
			'Tie rods, drag link and linkages are secure, with no missing nuts, bolts or cotter pins.',
			'Power steering fluid is at the right level and hoses are not leaking.',
		],
		categories: ['Steering'],
	},
	{
		id: 'suspension-frame',
		title: 'Suspension, frame and body',
		icon: Truck,
		intro: 'Look under the unit and along both sides.',
		items: [
			'Springs and leaves are not cracked, broken, shifted or missing.',
			'Air bags (where fitted) are inflated, secure and not leaking.',
			'Spring hangers, U-bolts and shock absorbers are secure and not damaged.',
			'Frame rails and cross-members are not cracked, bent or sagging.',
			'Body panels, doors, fenders and mud flaps are secure; nothing is loose or hanging.',
		],
		categories: ['Suspension', 'Frame', 'Body'],
	},
	{
		id: 'coupling',
		title: 'Coupling devices',
		icon: Link2,
		intro: 'Check the connection between the power unit and every trailer.',
		items: [
			'Fifth wheel is greased (where required), securely mounted and the locking jaws are closed around the kingpin.',
			'Release arm is in the locked position and the safety latch is engaged.',
			'No gap between the fifth wheel and the trailer’s upper plate.',
			'Kingpin and upper plate are not bent, cracked or worn.',
			'Pintle hooks, drawbars, safety chains or cables (where used) are secure and not damaged.',
			'Landing gear is fully raised and the handle is secured.',
		],
		categories: ['Coupling Devices', 'Kingpin'],
	},
	{
		id: 'engine-fuel',
		title: 'Engine, fuel, exhaust and hydraulics',
		icon: Cog,
		intro: 'Look in the engine compartment and along the fuel and exhaust systems.',
		items: [
			'Oil, coolant and other fluid levels are right; no leaks under the vehicle.',
			'Belts and hoses are not cracked, frayed or loose.',
			'Fuel tanks and caps are secure and not leaking.',
			'Exhaust system is secure, with no leaks, holes or soot marks, and nothing touches wiring, fuel or air lines.',
			'Hydraulic hoses, cylinders and fittings (where fitted) are secure and not leaking.',
		],
		categories: ['Fuel System', 'Exhaust System', 'Hydraulic System'],
	},
	{
		id: 'cargo',
		title: 'Cargo securement',
		icon: Package,
		intro: 'Check the load before you leave and again after you start driving.',
		items: [
			'Load is secured with the right number of tie-downs, in good condition, for its weight and type.',
			'Tie-downs, straps, chains and binders are tight and not damaged.',
			'Headboard, side boards, doors and tarps are secure.',
			'Nothing can shift, fall or blow off the vehicle.',
		],
		categories: ['Cargo Securement'],
	},
	{
		id: 'trailer',
		title: 'Trailer walk-around',
		icon: Container,
		intro: 'Repeat the checks for each trailer you pull.',
		items: [
			'Trailer lights, reflectors and conspicuity markings (see Lights and reflectors).',
			'Trailer tires, rims and hubs (see Tires, rims and hubs).',
			'Trailer air lines, brakes and suspension (see Air brakes and Suspension).',
			'Trailer doors, body and roof are secure and not damaged.',
		],
		categories: [],
	},
	{
		id: 'anything-else',
		title: 'Anything else',
		icon: ClipboardList,
		intro: 'If something is wrong and it doesn’t fit a section above, still write it up.',
		items: [
			'Anything unusual you noticed: smells, noises, leaks or damage.',
			'Anything your carrier asks you to check that isn’t listed here.',
		],
		categories: ['General', 'Other'],
	},
]
