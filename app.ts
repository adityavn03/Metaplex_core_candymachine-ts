import { createUmi } from '@metaplex-foundation/umi-bundle-defaults'
import {
	mplCandyMachine as mplCoreCandyMachine,
	create,
	addConfigLines,
	fetchCandyMachine,
	deleteCandyMachine,
	mintV1,
} from '@metaplex-foundation/mpl-core-candy-machine'
import {
	Umi,
	PublicKey,
	generateSigner,
	transactionBuilder,
	keypairIdentity,
	some,
	sol,
	dateTime,
	TransactionBuilderSendAndConfirmOptions,
} from '@metaplex-foundation/umi'
import { createCollection, createCollectionV1 } from '@metaplex-foundation/mpl-core'
import { setComputeUnitLimit } from '@metaplex-foundation/mpl-toolbox'

const umi=createUmi('http://127.0.0.1:8899').use(mplCoreCandyMachine());
const keypair = generateSigner(umi);
const collectionMint = generateSigner(umi);
const treasury = generateSigner(umi);
const candyMachine = generateSigner(umi);
umi.use(keypairIdentity(keypair));
const option:TransactionBuilderSendAndConfirmOptions={
    send:{skipPreflight:true},
    confirm:{commitment:'processed'},

}


//helper function which which the cnady is valid or not 
interface ExpectedCandyMachineState {
	itemsLoaded: number
	itemsRedeemed: number
	authority: PublicKey
	collection: PublicKey
}

async function checkCandyMachine(
	umi: Umi,
	candyMachine: PublicKey,
	expectedCandyMachineState: ExpectedCandyMachineState,
	step?: number
) {
	try {
		const loadedCandyMachine = await fetchCandyMachine(
			umi,
			candyMachine,
			option.confirm
		)
		const { itemsLoaded, itemsRedeemed, authority, collection } =
			expectedCandyMachineState
		if (Number(loadedCandyMachine.itemsRedeemed) !== itemsRedeemed) {
			throw new Error(
				'Incorrect number of items available in the Candy Machine.'
			)
		}
		if (loadedCandyMachine.itemsLoaded !== itemsLoaded) {
			throw new Error('Incorrect number of items loaded in the Candy Machine.')
		}
		if (loadedCandyMachine.authority.toString() !== authority.toString()) {
			throw new Error('Incorrect authority in the Candy Machine.')
		}
		if (
			loadedCandyMachine.collectionMint.toString() !== collection.toString()
		) {
			throw new Error('Incorrect collection in the Candy Machine.')
		}
		step &&
			console.log(`${step}. ✅ - Candy Machine has the correct configuration.`)
	} catch (error) {
		if (error instanceof Error) {
			step &&
				console.log(
					`${step}. ❌ - Candy Machine incorrect configuration: ${error.message}`
				)
		} else {
			step && console.log(`${step}. ❌ - Error fetching the Candy Machine.`)
		}
	}
}
async function main(){
    console.log("testing the mandy machine core");
    console.log("important account details");
    console.table({
        keypair:keypair.publicKey.toString(),
        collectionMint:collectionMint.publicKey.toString(),
        treasury:treasury.publicKey.toString(),
        candyMachine:candyMachine.publicKey.toString(),
    }
)

    //airdroping the some solana to my account 
    try {
	let airdropcon=await umi.rpc.airdrop(keypair.publicKey, sol(100), option.confirm)
    console.log(airdropcon);
	console.log(
		`1. ✅ - Airdropped 100 SOL to the ${keypair.publicKey.toString()}`
	)
    } catch (error) {
        console.log('1. ❌ - Error airdropping SOL to the wallet.')
    }

    try {
	await createCollectionV1(umi, {
		collection: collectionMint,
		name: 'My Collection',
		uri: 'https://example.com/my-collection.json',
	}).sendAndConfirm(umi, option)
	console.log(
		`2. ✅ - Created collection: ${collectionMint.publicKey.toString()}`
	)
    } catch (error) {
        console.log('2. ❌ - Error creating collection.')
    }

    // 3. Create a Candy Machine
try {
	const createIx = await create(umi, {
		candyMachine,
		collection: collectionMint.publicKey,
		collectionUpdateAuthority: umi.identity,
		itemsAvailable: 3,
		authority: umi.identity.publicKey,
		isMutable: false,
		configLineSettings: some({
			prefixName: 'Quick NFT #',
			nameLength: 11,
			prefixUri: 'https://example.com/metadata/',
			uriLength: 29,
			isSequential: false,
		}),
		guards: {
			botTax: some({ lamports: sol(0.001), lastInstruction: true }),
			solPayment: some({ lamports: sol(1.5), destination: treasury.publicKey }),
			startDate: some({ date: dateTime('2023-04-04T16:00:00Z') }),
			// All other guards are disabled...
		},
	})
	await createIx.sendAndConfirm(umi, option)
	console.log(
		`3. ✅ - Created Candy Machine: ${candyMachine.publicKey.toString()}`
	)
    } catch (error) {
        console.log('3. ❌ - Error creating Candy Machine.')
    }

    // 4. Add items to the Candy Machine
try {
	await addConfigLines(umi, {
		candyMachine: candyMachine.publicKey,
		index: 0,
		configLines: [
			{ name: '1', uri: 'https://gateway.irys.xyz/5mRRspgmKdZodK6jhWQgD9ypMCDfH3v4EgPS7E6UVRa4' },
			{ name: '2', uri: 'https://gateway.irys.xyz/ETvm5wFwLyd4GLujyejrShAc3Wb8yVzq39JhF7UyiqP9' },
			{ name: '3', uri: 'https://gateway.irys.xyz/Bg6qGEfVFRWJNccj7f98XjWBGCWfsbyLJCuYtxHYnNQq' },
		],
	}).sendAndConfirm(umi, option)
	console.log(
		`4. ✅ - Added items to the Candy Machine: ${candyMachine.publicKey.toString()}`
	)
    } catch (error) {
        console.log('4. ❌ - Error adding items to the Candy Machine.')
    }
    // 5. Verify the Candy Machine configuration
    await checkCandyMachine(
        umi,
        candyMachine.publicKey,
        {
            itemsLoaded: 3,
            authority: umi.identity.publicKey,
            collection: collectionMint.publicKey,
            itemsRedeemed: 0,
        },
        5
    )
    // 6. Mint NFTs
        try {
            const numMints = 3
            let minted = 0
            for (let i = 0; i < numMints; i++) {
                await transactionBuilder()
                    .add(setComputeUnitLimit(umi, { units: 800_000 }))
                    .add(
                        mintV1(umi, {
                            candyMachine: candyMachine.publicKey,
                            asset: generateSigner(umi),
                            collection: collectionMint.publicKey,
                            mintArgs: {
                                solPayment: some({ destination: treasury.publicKey }),
                            },
                        })
                    )
                    .sendAndConfirm(umi, option)
                minted++
            }
            console.log(`6. ✅ - Minted ${minted} NFTs.`)
        } catch (error) {
            console.log('6. ❌ - Error minting NFTs.')
        }
        // 7. Verify the Candy Machine configuration
        await checkCandyMachine(
            umi,
            candyMachine.publicKey,
            {
                itemsLoaded: 3,
                authority: umi.identity.publicKey,
                collection: collectionMint.publicKey,
                itemsRedeemed: 3,
            },
            7
        )

    
}
main().catch(console.error);